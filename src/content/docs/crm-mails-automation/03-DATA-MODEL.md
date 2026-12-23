---
title: "03 — Data Schema & Google Sheets Workbook Design"
description: "03 — Data Schema & Google Sheets Workbook Design"
---

# 03 — Data Schema & Google Sheets Workbook Design

One workbook, stable IDs, idempotent upserts, no row-position assumptions. All timestamps are ISO-8601 UTC (`2026-10-10T14:32:05Z`). Multi-value cells are newline-separated when human-editable, JSON when structured (documented per column).

## 0. Workbook tabs

| Tab | Role |
| --- | --- |
| `README` | Human documentation of the workbook: enums, conventions, "do not reorder columns" warning |
| `A_Companies` | One row per contactable company–contact record (authoritative) |
| `B_OutreachLog` | Append-only activity ledger |
| `C_Campaigns` | Campaign definitions, approval state, counters |
| `D_Settings` | Configurable defaults (never secrets) |
| `E_Summary` | Dashboard totals, written by Workflow F |
| `F_ImportArchive` | Raw source rows + import outcomes (preserves original data) |
| `G_SystemLog` | Audit log + workflow execution/health events |

Column order is frozen after creation; new columns are **appended at the end** on the right. Writers address columns by header lookup, never by index.

## 1. Identity & deduplication

- `company_id` = `dfc_` + first 12 hex chars of `SHA-256(dedup_key)`. Deterministic → repeat imports, file re-uploads and manual row moves can never create a second record or mis-associate one.
- `dedup_key` priority:
  1. Email present → `email:<normalized_email>` (email identifies the inbox = the contact).
  2. No email, valid phone → `name+phone:<normalized_name>|<e164ish_phone>`.
  3. Neither → `name+src:<normalized_name>|<source_file>|<source_row_number>` (review-flagged).
- Normalization: emails lowercased/trimmed; company names lowercased, punctuation stripped, suffix noise removed (`pvt ltd`, `llp`, `inc`), whitespace collapsed; URLs → origin + lowercase host, `https://` implied; phones stripped to digits (10-digit Indian numbers get `+91`).
- Same email + different name spellings → one record; alternate spellings recorded in the import archive and `notes`, row flagged for review. Different emails on the same company are **kept as separate contact rows** (never silently deleted); the UI groups by `company_key` (normalized name, added column, see §2).
- Import outcomes per row: `inserted`, `updated`, `duplicate_skipped`, `invalid_email`, `needs_review`, `rejected`.

## 2. Tab A — `A_Companies` (columns, in order)

Spec-mandated columns first, then documented extensions.

| # | Column | Type | Notes |
| --- | --- | --- | --- |
| 1 | `company_id` | text | stable ID (§1) |
| 2 | `company_name` | text | as-provided (display) |
| 3 | `website` | text | normalized origin or blank |
| 4 | `industry` | enum | §4.1 |
| 5 | `partnership_types` | text | newline list of enums §4.2 (multi-select) |
| 6 | `suggested_sponsorship_tier` | enum | §4.3 |
| 7 | `priority` | enum | `High` \| `Medium` \| `Low` |
| 8 | `priority_score` | number | 0–100 (§6) |
| 9 | `priority_reason` | text | human-readable composition of the score |
| 10 | `contact_name` | text | usually blank in source data |
| 11 | `contact_role` | text | e.g. `PR`, `partnerships` inbox |
| 12 | `email` | text | normalized |
| 13 | `phone` | text | digits only; blank when source was lossy |
| 14 | `source_file` | text | original file name |
| 15 | `categorization_status` | enum | §4.5 |
| 16 | `outreach_status` | enum | §4.6 — business lifecycle (primary) |
| 17 | `assigned_to` | text | Clerk user id / name |
| 18 | `last_contacted_at` | timestamp | derived from Outreach Log |
| 19 | `next_followup_at` | timestamp | set by Workflow E or manual |
| 20 | `last_reply_at` | timestamp | derived from Outreach Log |
| 21 | `notes` | text | free text (sanitized) |
| 22 | `created_at` | timestamp | first import |
| 23 | `updated_at` | timestamp | last write (any writer) |
| 24 | `company_key` | text | normalized name key; UI grouping + dedup reporting |
| 25 | `priority_confidence` | enum | `High` \| `Medium` \| `Low` (§6) |
| 26 | `priority_evidence` | JSON | `[{field,value,source}]` — verified facts only |
| 27 | `expected_cash_amount` | number | ₹ target, **not** a commitment; separate from in-kind |
| 28 | `expected_in_kind_value` | number | ₹ estimate of in-kind target; separate from cash |
| 29 | `confirmed_amount` | number | actual confirmed value (blank until Confirmed) |
| 30 | `confirmed_value_type` | enum | `Cash` \| `In-kind` \| `Mixed` \| blank |
| 31 | `suppressed` | boolean | `TRUE` blocks all future sends |
| 32 | `suppressed_reason` | text | e.g. `unsubscribe`, `bounce-hard`, `manual` |
| 33 | `followup_count` | number | sent follow-up attempts (Workflow E) |
| 34 | `last_activity_id` | text | pointer to latest Outreach Log row |

Reasons for extensions: spec requires score/confidence/reason/evidence stored **separately** (added 25–26), cash vs in-kind kept **separate** (27–29), suppression checked before sending (31–32), stable grouping/dedup keys (24), and follow-up counting (33).

## 3. Tab B — `B_OutreachLog` (append-only)

| # | Column | Type | Notes |
| --- | --- | --- | --- |
| 1 | `activity_id` | text | `act_` + ULID (unique) |
| 2 | `company_id` | text | FK → Companies |
| 3 | `campaign_id` | text | FK → Campaigns or `SYSTEM_FOLLOWUP` |
| 4 | `activity_type` | enum | §4.7 |
| 5 | `email_subject` | text | rendered subject, when applicable |
| 6 | `recipient` | text | email used for this activity |
| 7 | `message_id` | text | provider message id |
| 8 | `thread_id` | text | provider thread id |
| 9 | `timestamp` | timestamp | event time (UTC) |
| 10 | `delivery_status` | enum | §4.8 — **transport** plane |
| 11 | `reply_classification` | enum | §4.9 — only on reply events |
| 12 | `notes` | text | error text, provider response, actor notes |
| 13 | `idempotency_key` | text | e.g. `send:<campaign_id>:<company_id>` — unique |
| 14 | `actor` | text | Clerk user id or `system:<workflow>` |
| 15 | `correlation_id` | text | ties dashboard request → n8n run → log rows |
| 16 | `is_test` | boolean | test-mode sends flagged; excluded from analytics by default |

Never updated in place except `delivery_status` transitions of the same message (e.g. `sent` → `delivered` → `bounced`), which append a new row referencing the same `message_id`; the row with the greatest timestamp wins for display.

## 4. Tab C — `C_Campaigns`

| # | Column | Type | Notes |
| --- | --- | --- | --- |
| 1 | `campaign_id` | text | `cmp_` + ULID |
| 2 | `campaign_name` | text | |
| 3 | `target_categories` | JSON | `{industries:[], partnership_types:[], priorities:[], min_score:0}` — explains how recipients were selected |
| 4 | `email_template` | JSON | `{subject, body, variables:[]}` — `{{company_name}}` etc. |
| 5 | `sender` | text | from-address (validated against allowed senders) |
| 6 | `status` | enum | §4.10 |
| 7 | `created_at` | timestamp | |
| 8 | `approved_by` | text | Clerk user id — **must** be set for status≥Approved |
| 9 | `approved_at` | timestamp | |
| 10 | `recipient_count` | number | frozen count at approval |
| 11 | `sent_count` | number | from Workflow C results |
| 12 | `failed_count` | number | |
| 13 | `reply_count` | number | from Workflow D matching |
| 14 | `batch_limit` | number | per-run cap |
| 15 | `send_window_start` / 16 `send_window_end` | text | `HH:mm` IST |
| 17 | `test_mode` | boolean | test sends go only to `DEFAULT_TEST_INBOX` |
| 18 | `notes` | text | |
| 19 | `updated_at` | timestamp | |

Recipients are **not** stored on the campaign row; they are resolved to company IDs at approval time and frozen as a JSON snapshot column 20 `recipient_ids` (JSON array) so a later Companies edit cannot silently change who receives an approved campaign.

## 5. Tab D — `D_Settings`

Key/value/description/updated_at/updated_by rows. Seeded keys:

- `tier_definitions` (JSON; seeded from brochure: Title 30000+, Gold 20000–30000, Silver 10000–20000, Bronze 5000–10000, Goodies in-kind, Internship/talent, Custom; the product-spec labels are `High`-priority alternates documented in README tab)
- `industry_categories`, `partnership_types` (JSON arrays — UI dropdowns)
- `classification_rules_v1` (JSON rule table: `[{id,name,match:{name_regex?,domain_regex?,email_regex?},industry,partnership_types,weight}]`) — interpreted identically by app and n8n
- `scoring_weights` (JSON: `{industry_relevance,partnership_fit,contribution_potential,contact_quality,program_evidence,history_signals}` summing to 100)
- `priority_thresholds` (`{high:70, medium:40}`)
- `followup_policy` (`{interval_days:5, max_attempts:2, skip_on_reply:true, auto_send:false, auto_send_enabled_by:null}`)
- `send_limits` (`{daily:50, hourly:200, min_gap_seconds:2}`)
- `sending_window`, `default_sender`, `default_test_inbox`
- `status_mappings` (transport → business transition overrides, §7)
- `integration_health_webhook_flags`

**Secrets never belong here** (no tokens, no keys, no OAuth material).

## 6. Priority scoring (transparent, stored component-wise)

`priority_score` (0–100) = sum of weighted components; every component is stored inside `priority_reason`/`priority_evidence`:

| Component | Max | Source |
| --- | --- | --- |
| `industry_relevance` | 25 | industry enum → configurable fit map in Settings |
| `partnership_fit` | 20 | plausible partnership types × tier capacity (from data only) |
| `contribution_potential` | 25 | known programs/credits/tier evidence; **0 with confidence penalty when unknown** |
| `contact_quality` | 15 | named person +8, role inbox +5, generic/other +2, personal Gmail +0 |
| `program_evidence` | 10 | verified links/notes in `priority_evidence` only — never invented |
| `history_signals` | 5 | opened/replied/attended prior events (from Outreach Log) |

- Priority: `score ≥ settings.high` → High; `≥ settings.medium` → Medium; else Low.
- Confidence: High = ≥3 components have verified inputs; Medium = 2; Low = ≤1 or majority `Unknown`. Missing company info stays `Unknown / Needs review` — the system never fabricates capabilities.
- All fields manually editable; manual edits set `priority_reason` prefix `[manual]` and are audited.

## 7. Status lifecycle (transport vs. business)

### 4.6 `outreach_status` (business plane)
`Unclassified → Ready for Review → Approved → Queued → Sending → Sent → Delivered → Replied → Interested | Negotiating | Confirmed | Declined` plus terminal/side states `Bounced`, `Failed`, `Follow-up Due`, `Unsubscribed`.

### 4.8 `delivery_status` (transport plane, Outreach Log only)
`queued | sending | sent | delivered | bounced_soft | bounced_hard | failed | unknown`.

### Transition rules (enforced in `lib/domain/status.ts` and Workflow C/D)

1. Transport events **never regress** a higher business state: `delivered` does not overwrite `Replied/Interested/Negotiating/Confirmed/Declined`; a hard bounce only moves status to `Bounced` if no reply was ever received.
2. Sending requires `outreach_status = Approved` **and** valid email **and** `suppressed = FALSE`.
3. `Replied` is set the moment a reply is matched (classification stored separately); business outcome (`Interested`, `Negotiating`, `Declined`, …) requires either clear classification confidence ≥ threshold or human confirmation.
4. Only humans (or an explicitly enabled policy) move to `Confirmed`; AI classification alone can never confirm a sponsorship or send an unapproved response.
5. Every transition appends an Outreach Log event (`activity_type=status_change`, actor, before→after) and updates `updated_at`.
6. `Follow-up Due` is computed, not sent: Workflow E sets it when `next_followup_at ≤ now` and eligibility passes.

### 4.5 `categorization_status`
`Unclassified | Suggested | Needs Review | Approved | Rejected | Manually Set`.

### 4.1 Industry enums (default; editable in Settings)
`AI and machine learning, Cloud infrastructure and hosting, Developer tools and open-source platforms, Cybersecurity, Hardware electronics and robotics, Fintech and financial services, Education and training, Software and SaaS, Consumer brands and merchandise, Food and beverages, Printing and event services, Recruitment and talent, Other, Unknown / Needs review`

### 4.2 Partnership enums
`Cash sponsorship, Cloud or API credits, Developer tools, Hardware or equipment, Goodies and merchandise, Food and refreshments, Event services, Mentorship or judging, Internship and recruitment, Marketing or media partnership, Other`

### 4.3 Sponsorship tier enums
`Title, Gold, Silver, Bronze, Goodies / In-kind, Internship / Talent, Custom, Unknown`

### 4.7 `activity_type` enums
`import_insert, import_update, import_duplicate, import_invalid, import_review, categorization_suggested, categorization_approved, categorization_rejected, categorization_manual, status_change, campaign_created, campaign_approved, campaign_paused, campaign_cancelled, queued, send_attempt, send_success, send_error, delivery, bounce, reply_received, reply_classified, followup_draft_created, followup_sent, unsubscribe, manual_note, export, system_sync, system_error`

### 4.9 `reply_classification` enums
`Interested, Request for Information, Negotiating, Declined, Out of Office, Unsubscribe, Unrelated, Needs Manual Review`

### 4.10 `campaign_status` enums
`Draft, Pending Approval, Approved, Queued, Sending, Paused, Completed, Cancelled, Failed`

## 8. Tab E — `E_Summary`

Columns: `metric_key | metric_value | updated_at | source`. Written **only** by Workflow F (recomputed, never hand-edited). Keys: `total_companies`, `categorized`, `pending_review`, `high_priority`, `approved_ready`, `queued`, `sent`, `delivered`, `bounced`, `replies`, `interested`, `negotiating`, `confirmed`, `declined`, `followups_due`, `unsubscribed`, `pipeline_conversion` (JSON: sent→replied→interested→confirmed rates). Dashboard Overview reads these plus live queries for recent activity.

## 9. Tab F — `F_ImportArchive`

Columns: `import_batch_id | source_file | source_sheet | source_row_number | raw_row_json | normalized_email | normalized_name | company_id | import_status | issues | imported_at | imported_by`.

- Preserves **every original cell** (`raw_row_json`) so no source information is ever lost, even for rejected rows.
- `import_status` ∈ §1 outcomes; `issues` is a JSON array (`missing_email`, `invalid_email`, `name_mismatch`, `phone_unusable`, `aligned_uncertain`, …).
- Repeat imports: rows already present (`company_id` exists) → `duplicate_skipped` with a link to the batch that inserted them.
- Import report (shown in UI after job completion): total rows, valid contacts, missing emails, duplicates, invalid emails, needs-review — computed from this tab.

## 10. Tab G — `G_SystemLog`

Columns: `log_id | timestamp | workflow | severity | correlation_id | entity_type | entity_id | message | details_json | actor`.

Sources: dashboard audit events (approvals, sends, exports, sensitive edits), n8n workflow completions/failures (A–F), reconciliation findings, alert dispatch records. Feeds `/system` (health view) and satisfies the audit-logging requirement.

## 11. Write conventions (all writers)

- Header-name based column resolution; append-only for B/G/F; upsert by `company_id` for A; upsert by `campaign_id` for C.
- Writes chunked ≤200 rows; a single "lock" convention per workflow (n8n Execute Workflow serialization) avoids concurrent writers; Sheets' own optimistic locking is a backstop.
- Formula-injection guard on **every** string cell (`'` prefix).
- Values validated against enums before write; unknown enum → row rejected and logged (never silently coerced).
- Empty vs missing: empty string means "known empty"; literal `UNKNOWN` is used only in `industry`/tier fields per enum design — all other unknowns stay blank.
