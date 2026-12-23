---
title: "04 — n8n Workflow Design"
description: "04 — n8n Workflow Design"
---

# 04 — n8n Workflow Design

Six separate workflows (A–F) plus one shared error workflow. n8n owns all Google Sheets and Gmail credentials. Every webhook requires HMAC-SHA256 authentication; no workflow ever accepts an unauthenticated send request.

## 1. Diagram

```mermaid
flowchart LR
  subgraph DASH["Next.js Dashboard — Vercel (server-side only)"]
    UI["App Router UI"]
    API["Route Handlers / Server Actions<br/>Clerk session + capability check + Zod"]
    SIG["HMAC signer + idempotency keys"]
    WH["/api/webhooks/n8n<br/>HMAC verifier"]
  end

  subgraph N8N["n8n (self-hosted)"]
    WA["A · Import & Sync<br/>webhook: /doomforge/import"]
    WB["B · Categorization<br/>webhook: /doomforge/categorize + cron"]
    WC["C · Approved Outreach<br/>webhook: /doomforge/send-batch"]
    WD["D · Inbound Replies<br/>Gmail trigger / poll 5 min"]
    WE["E · Follow-up Scheduling<br/>cron 10:00 IST daily"]
    WF["F · Reconcile & Monitor<br/>cron hourly + 23:30 IST"]
    ERR["X · Error Workflow<br/>retry queue + alerts"]
  end

  subgraph EXT["External systems"]
    GS[("Google Sheets workbook<br/>A–G tabs — authoritative")]
    GM[("Gmail / Workspace mailbox")]
    LLM[("Optional LLM API")]
    ALERT[("Ops alert email")]
  end

  UI --> API --> SIG
  SIG --> WA
  SIG --> WB
  SIG --> WC
  SIG -->|campaign pause/cancel| WC
  WA --> GS
  WB --> GS
  WB -. "ambiguous rows only" .-> LLM
  WC --> GS
  WC --> GM
  WD <--> GM
  WD --> GS
  WE --> GS
  WE -. "draft created (not sent)" .-> GS
  WF --> GS
  WF --> WH
  WA & WB & WC & WD & WE & WF -. on failure .-> ERR
  ERR --> GS
  ERR --> ALERT
  WD & WF -. job status / health callbacks .-> WH
```

## 2. Shared webhook contract

**Outbound (dashboard → n8n)** headers on every call:

```http
POST /webhook/doomforge/<name>
Content-Type: application/json
X-DF-Token: <shared secret>                      # n8n Header Auth credential
X-DF-Idempotency-Key: <stable key, e.g. import_batch_id / send:cmp_123:dfc_abc>
X-DF-Correlation-Id: <ulid>
```

Authentication is enforced by n8n's native **Header Auth** credential
(`x-df-token` = the shared secret; synchronous constant-time compare, no
workflow code involved). Raw-body HMAC signing is *not* practical inside n8n
webhook nodes, so the token replaces the earlier timestamped-signature scheme;
idempotency keys and payload re-validation (Zod-equivalent checks in the guard
Code nodes of each workflow) close the remaining gaps. Long-running jobs
(import, send-batch) respond immediately with `noData` and continue in the
background; the dashboard reads results back through the Read API.

Invalid auth → HTTP 401 with no detail. Duplicate idempotency key → no-op
(safe replay, documented as such in the workflow notes).

**Inbound (n8n → dashboard)** to `POST /api/webhooks/n8n`: HMAC-SHA256 over
`timestamp + "." + rawBody` with `N8N_CALLBACK_SECRET` (implemented in the
dashboard route). Events: `reply_matched`, `health_check`, `workflow_error`.

Common response envelope: `{ ok, status, correlation_id, job_id?, errors: [{code,message,row?}], data? }`.

## 3. Workflow A — Import & Synchronize

**Trigger:** webhook `/doomforge/import` (authenticated, async `noData` response).
Status polling uses the Read API against `F_ImportArchive`.

**Input:**
```json
{
  "import_batch_id": "imp_01J...",
  "source_file": "companies_master.xlsx",
  "imported_by": "user_xxx",
  "rows": [{
    "source_sheet": "Sheet1", "source_row_number": 4,
    "company_id": "dfc_2f9a1c77b3d4",
    "company_name": "Jet Brains", "website": "https://jetbrains.com",
    "email": "pr@jetbrains.com", "phone": "", "contact_name": "",
    "contact_role": "PR", "raw_row": { "...": "original cells" }
  }]
}
```

**Steps:**
1. Verify HMAC + idempotency; load existing `company_id`s (Companies tab, cached within run).
2. Re-validate each row (defense in depth): required fields, email format, enum sanity, formula-injection sanitize.
3. Classify outcome: `inserted` / `updated` (name/website enrichment only — never overwrite human-edited fields like `outreach_status`, `assigned_to`, `notes`) / `duplicate_skipped` / `invalid_email` / `needs_review`.
4. Upsert Companies (header-based columns, chunked ≤200).
5. Append all rows to `F_ImportArchive` with `raw_row_json` + issues.
6. Write a `G_SystemLog` entry; return/notify structured report: totals, valid, missing email, duplicates, invalid, needs review.
7. Safe retries: chunk-level retry with backoff; because upserts are keyed by `company_id`, re-running the whole batch is harmless.

## 4. Workflow B — Categorization

**Trigger:** webhook `/doomforge/categorize` (on-demand for selected IDs) + cron (batch of unclassified rows).

**Input:** `{ request_id, mode: "rules" | "rules+llm", company_ids?: [...], batch_size?: 100, requested_by }`

**Steps:**
1. Read target rows from Companies (`categorization_status = Unclassified` when no IDs supplied).
2. Load `classification_rules_v1` + `industry_categories` from Settings; apply deterministic rules (same JSON rule table the app uses; single source of truth).
3. Rows matching exactly one strong rule → `Suggested` with reason, confidence `High`.
4. Conflicting/weak matches → optional LLM call (only if enabled) returning strict JSON `{industry, partnership_types, tier, confidence, reason}`; prompt contains only provided company fields — the LLM may answer `Unknown`.
5. Write suggestion fields (`industry`, `partnership_types`, `suggested_sponsorship_tier`, `priority_*`, `categorization_status=Suggested|Needs Review`) — **never** changes `outreach_status`, never queues email.
6. Log run; return summary.

Manual review happens in the dashboard: approve → `categorization_status=Approved` + `outreach_status=Ready for Review`; reject → `Rejected`; edit → `Manually Set`. Writes flow back through n8n `/doomforge/company-write`.

## 5. Workflow C — Approved Outreach (highest-risk workflow)

**Trigger:** webhook `/doomforge/send-batch`. Also handles `campaign-action` (pause/cancel).

**Input:** `{ campaign_id, batch_id, mode: "test" | "live", company_ids: [...], requested_by, idempotency_key }` — note: **template, sender, targets come from the Campaign row in Sheets, not from this payload.**

**Steps (every check server-side; the request payload is never trusted):**
1. HMAC + idempotency verification.
2. Load campaign row: must have `status ∈ {Approved, Queued}` and `approved_by` set — else 403-equivalent rejection.
3. Re-resolve `recipient_ids` from the campaign snapshot; intersect with the requested batch; **drop** any recipient where: company row missing, `email` invalid/blank, `suppressed = TRUE`, `outreach_status ≠ Approved`, already has `send_success` for this campaign (idempotency `send:<campaign_id>:<company_id>`).
4. Send-window and rate checks: daily cap, hourly cap, min gap; outside window → remaining batch re-queued with `queued` activity row.
5. Render template per recipient from **verified** fields only (`company_name`, `contact_role`, or explicit manual placeholders — unresolved variables abort that recipient, never send raw `{{...}}`).
6. Test mode: redirect all mail to `default_test_inbox`, mark `is_test=TRUE`, never touch real recipients.
7. Send via Gmail node (the provider boundary — swapping to another provider changes only this node). Capture `message_id`, `thread_id`.
8. Append Outreach Log rows: `send_attempt` before, `send_success` (with IDs, `delivery_status=sent`) or `send_error` after; update Companies (`outreach_status=Sent`, `last_contacted_at`); update campaign counters.
9. Errors: 429/5xx/timeouts → retry ≤3 with exponential backoff; permanent failure → `outreach_status=Failed`, log reason; batch continues and reports per-message results.
10. Duplicate webhook replay → every send is guarded by the idempotency key; replay produces **zero** additional emails.

**Output:** `{ campaign_id, batch_id, results: [{company_id, status, message_id?, error?}], sent, skipped, failed, correlation_id }`

## 6. Workflow D — Inbound Replies

**Trigger:** Gmail trigger (poll every 5 min) on the outreach mailbox; labelled messages processed preferentially.

**Steps:**
1. Fetch new messages (dedupe by `message_id` against Outreach Log before anything else — duplicate events are no-ops).
2. Match to outreach: first by `thread_id`, then `In-Reply-To`/`References` headers, then recipient address of a prior `send_success`. No match → `Needs Manual Review` queue (forwarded/unrelated mail never mutates company status).
3. Ambiguity guard: if a thread matches multiple companies or sender contradicts thread owner → manual review, no status change.
4. Classify: deterministic rules first (unsubscribe keywords, out-of-office headers, bounce markers); optional LLM assist for the rest. Stored as `reply_classification` with confidence in `notes`.
5. Update: append `reply_received` (+`reply_classified`) to Outreach Log; set Companies `last_reply_at`, `outreach_status=Replied`; business outcomes applied per status rules (docs/03 §7) — `Unsubscribe` → `suppressed=TRUE`.
6. Callback `reply_matched` to `/api/webhooks/n8n` for UI freshness.
7. **Never** auto-send any response; negotiations and ambiguous replies always route to human review.

## 7. Workflow E — Follow-up Scheduling

**Trigger:** cron daily 10:00 IST.

**Steps:**
1. Eligible = `outreach_status ∈ {Sent, Delivered, Follow-up Due}` AND `next_followup_at ≤ now` AND `followup_count < followup_policy.max_attempts` AND no reply ever AND `suppressed = FALSE`.
2. Skip `Replied, Interested, Negotiating, Confirmed, Declined, Bounced, Unsubscribed, Failed` unless `followup_policy.skip_on_reply=false` (explicit override only).
3. Create a **draft** (Outreach Log `followup_draft_created`, campaign `SYSTEM_FOLLOWUP`), set `Follow-up Due`, surface in dashboard.
4. Auto-send only when `followup_policy.auto_send=true` **and** `auto_send_enabled_by` is set (explicit human enable, audited). Default is off — drafts only.
5. Increment `followup_count` when a follow-up is actually sent; schedule the next interval.

## 8. Workflow F — Reconciliation & Monitoring

**Trigger:** cron hourly (light) + 23:30 IST (full).

**Steps:**
1. Recompute `E_Summary` totals from A/B/C (replies, sent, delivered, confirmed, conversions).
2. Consistency checks: Outreach Log `company_id`s exist in Companies (orphan report); `send_success` rows have `message_id`; campaign counters match log counts; status/transport contradictions (e.g. `Confirmed` + `failed` latest transport — reported, not auto-fixed).
3. Detect rows with `updated_at` newer than last sync (manual spreadsheet edits) and log them.
4. Retry queue: re-drive transient failures (import chunks, sends, reply writes) up to their retry limits.
5. Health snapshot → `G_SystemLog` + callback `health_alert` for persistent failures (≥3 consecutive runs). Alert email to `OPS_ALERT_EMAIL`.
6. Never auto-deletes or auto-merges records; conflicts are surfaced for human correction in `/system`.

## 9. Error workflow X (shared)

Set as "Error Workflow" for A–F. Classifies failures: *transient* (retry with exponential backoff, max 3, then park in retry queue and alert) vs *permanent* (auth, validation, missing rows → immediate alert + System Log, no retry). All failures carry `correlation_id` so a dashboard action can be traced through n8n executions to sheet rows.

## 10. Webhook inventory & auth matrix (Phase 3 implementation)

Workflow JSON is generated by `scripts/generate-n8n-workflows.ts` into
`n8n/workflows/` and installed with `scripts/install-n8n-workflows.ts`
(docs/06). Implemented endpoints:

| Path | Workflow | Method | Auth | Notes |
| --- | --- | --- | --- | --- |
| `/doomforge/import` | A Import & Sync | POST | Header Auth (`x-df-token`) | async `noData`; idempotent by `import_batch_id` + deterministic `company_id` |
| `/doomforge/categorize` | B Categorization | POST | Header Auth | suggestion-only; never touches outreach status |
| `/doomforge/send-batch` | C Approved Outreach | POST | Header Auth + campaign approval re-check | async `noData`; per-recipient `send:<campaign_id>:<company_id>` |
| `/doomforge/read` | H Read API | POST | Header Auth | whitelisted sheet + where/order/limit |
| `/doomforge/company-write` | J Company Write | POST | Header Auth | allowlisted fields only; audits status changes |
| `/doomforge/campaign-write` | K Campaign Write | POST | Header Auth | sendable status requires `approved_by` + `approved_at` |
| `/api/webhooks/n8n` (dashboard) | callbacks | POST | HMAC (`N8N_CALLBACK_SECRET`) | events: `reply_matched`, `health_check`, `workflow_error` |

Triggers without webhooks: D (Gmail poll), E + F (cron), X (error trigger).

No publicly reachable webhook can send email. Workflow C additionally
re-validates approval state, suppression, idempotency and daily limits from
the workbook — so even a valid-token request cannot send an unapproved
campaign or a duplicate message.

## 11. n8n operational notes

- Self-hosted n8n with its own Postgres (n8n's execution store is not business data).
- Credentials inside n8n: `DOOMFORGE Sheets (OAuth2)`, `DOOMFORGE Gmail (OAuth2)`,
  `DOOMFORGE n8n inbound (header)` — exact names link at import time. Rotate per team policy.
- `EXECUTIONS_DATA_PRUNE=true` with reasonable retention; execution history is for debugging, `G_SystemLog` is the audit record.
- Environment variables in n8n: `DF_SPREADSHEET_ID`, `DF_APP_BASE_URL`,
  `DF_CALLBACK_SECRET`, `DF_SEND_DAILY_LIMIT`, `DF_SEND_MIN_GAP_SECONDS`,
  `DF_SEND_WINDOW_START/END`, `DF_FOLLOWUP_INTERVAL_DAYS`,
  `DF_FOLLOWUP_MAX_ATTEMPTS` (+ optional LLM key later). Full rundown in docs/06.
- Import the generated workflows (`npm run n8n:gen && npm run n8n:install`),
  then confirm the Update-node key columns and both Gmail nodes in the editor
  before activating anything.
