---
title: "02 — Architecture, Folder Structure & Technical Design"
description: "02 — Architecture, Folder Structure & Technical Design"
---

# 02 — Architecture, Folder Structure & Technical Design

## 1. Stack (as specified)

| Concern | Choice |
| --- | --- |
| Framework | Next.js (latest, App Router) + TypeScript strict |
| Styling | Tailwind CSS + shadcn/ui + Lucide icons |
| Auth | Clerk (middleware + server helpers) |
| Automation | n8n (self-hosted; separate docs/04) |
| Business store | Google Sheets — authoritative, single writer = n8n |
| Email | Gmail / Google Workspace via n8n (provider boundary documented) |
| AI (optional) | `lib/ai/provider.ts` interface, `noop` default; never required |
| Validation | Zod everywhere (API payloads, env, import rows, sheet cells) |
| Charts | Recharts |
| CSV/XLSX parse | `papaparse` (CSV) + `exceljs` (XLSX, maintained replacement for the stale npm `xlsx` package) |
| Tables/forms | TanStack Table + react-hook-form + shadcn |
| Client data | SWR polling (no durable DB by design) |
| Tests | Vitest (unit/domain) + Playwright (selected E2E) |
| Deploy | Vercel (dashboard) + separate n8n host |

No second database. All durable business state lives in the Google Sheets workbook (docs/03). The dashboard is stateless.

## 2. System context

```text
┌──────────────────────────┐        HMAC-signed HTTPS        ┌──────────────────────────┐
│  Next.js dashboard       │ ──────────────────────────────▶ │  n8n (self-hosted)       │
│  (Vercel)                │       (server-side only)        │                          │
│                          │                                 │  A Import & Sync         │
│  Clerk session + role    │ ◀────────────────────────────── │  B Categorization        │
│  Route handlers /        │   callbacks (job status,        │  C Approved Outreach     │
│  server actions          │   replies, health alerts)       │  D Inbound Replies       │
│                          │                                 │  E Follow-up Scheduling  │
│  DATA_SOURCE=mock|live   │                                 │  F Reconcile & Monitor   │
└──────────────────────────┘                                 └───────────┬──────────────┘
                                                                         │ Google service account
                                                             ┌───────────▼──────────────┐
                                                             │ Google Sheets workbook   │
                                                             │ (A–G tabs, authoritative)│
                                                             └───────────┬──────────────┘
                                                                         │ Gmail OAuth (n8n only)
                                                             ┌───────────▼──────────────┐
                                                             │ Gmail / Workspace mailbox│
                                                             └──────────────────────────┘
```

Key rules:

- **n8n is the single writer to Google Sheets.** The dashboard never writes to Sheets directly (optional read-only direct access is possible but off by default). This removes write races and keeps Google credentials in one place.
- **Outbound (dashboard → n8n):** every call is server-side, HMAC-SHA256-signed with `N8N_SHARED_SECRET` and carries an idempotency key. Payloads validated with Zod on both ends.
- **Inbound (n8n → dashboard):** `POST /api/webhooks/n8n`, verified with `N8N_CALLBACK_SECRET`. Used only for job-status and health notifications; normal UI reads poll Sheets via n8n.
- **Degraded mode:** if n8n is unreachable, all dashboard pages render with last-known data (client cache) plus a persistent "Integration degraded" banner; no crash, no silent data loss. Mutations are rejected with an explanatory error.

## 3. Data flows

1. **Import** — user uploads CSV/XLSX → parsed + mapped + normalized client-visible preview → server route validates → signed payload to n8n Workflow A → n8n upserts Companies + writes Import Archive/System Log → dashboard polls job status.
2. **Reads** — server route → n8n read endpoints → Sheets. Cached briefly per request; SWR revalidates every 15–30 s on heavy pages.
3. **Categorize** — deterministic rule table (JSON in Settings tab, interpreted identically by app and n8n Code node) → optional LLM only for ambiguous rows (if `AI_PROVIDER` set) → suggestions stored with score/confidence/reason/evidence → human approve/edit/reject.
4. **Outreach** — campaign created from segment filters → recipients frozen into Campaign + previewed → explicit approval (role-checked, recorded) → dashboard sends signed batch to Workflow C → C re-validates every recipient server-side → Gmail send → Outreach Log + Companies updated.
5. **Replies** — Workflow D polls the mailbox → matches by `thread_id`/`message_id`/sender → classifies → updates sheets → dashboard polls.
6. **Follow-ups** — Workflow E schedule → eligibility rules → draft queued for review (auto-send only if explicitly enabled in Settings).

## 4. Proposed folder structure

```text
crm_mails_automation/
├─ .env.example                      # template (committed)
├─ .env.local                        # real secrets (gitignored)
├─ components.json                   # shadcn/ui config
├─ next.config.ts
├─ package.json / tsconfig.json / eslint.config.mjs / postcss config
├─ src/
│  ├─ middleware.ts                  # Clerk route protection
│  ├─ app/
│  │  ├─ layout.tsx  globals.css     # theme tokens, fonts
│  │  ├─ sign-in/[[...sign-in]]/page.tsx
│  │  ├─ sign-up/[[...sign-up]]/page.tsx        # invitation-only, see 05
│  │  ├─ (app)/                      # authenticated shell (sidebar + topbar)
│  │  │  ├─ layout.tsx               # sidebar, global search, notifications, profile, quick actions
│  │  │  ├─ page.tsx                 # Overview
│  │  │  ├─ companies/page.tsx
│  │  │  ├─ companies/[companyId]/page.tsx      # profile: history, reasoning, threads, actions
│  │  │  ├─ categorization/page.tsx  # review queue + bulk approve
│  │  │  ├─ pipeline/page.tsx        # board + table views
│  │  │  ├─ campaigns/page.tsx
│  │  │  ├─ campaigns/[campaignId]/page.tsx     # builder, recipients, preview, approval, analytics
│  │  │  ├─ replies/page.tsx         # inbox + classification + next actions
│  │  │  ├─ analytics/page.tsx
│  │  │  ├─ settings/page.tsx        # tiers, intervals, limits, rules, roles (no secrets)
│  │  │  └─ system/page.tsx          # integration health, workflow runs, audit log (Workflow F)
│  │  └─ api/
│  │     ├─ imports/route.ts                     # POST create import job
│  │     ├─ imports/[jobId]/route.ts             # GET job status
│  │     ├─ companies/route.ts                   # GET list/search (paged)
│  │     ├─ companies/[companyId]/route.ts       # GET detail / PATCH edit
│  │     ├─ companies/[companyId]/status/route.ts# PATCH business status (audited)
│  │     ├─ categorization/route.ts              # POST suggest / approve / reject / bulk
│  │     ├─ campaigns/route.ts                   # GET list / POST create
│  │     ├─ campaigns/[campaignId]/approve/route.ts
│  │     ├─ campaigns/[campaignId]/send/route.ts # role-gated; test|live
│  │     ├─ campaigns/[campaignId]/recipients/route.ts
│  │     ├─ replies/route.ts
│  │     ├─ analytics/route.ts
│  │     ├─ health/route.ts
│  │     └─ webhooks/n8n/route.ts                # HMAC-verified callbacks
│  ├─ components/
│  │  ├─ ui/                         # shadcn primitives only
│  │  ├─ layout/                     # sidebar, topbar, search, notifications, quick-actions, demo-badge
│  │  ├─ overview/ · companies/ · categorization/ · pipeline/ · campaigns/ · replies/ · analytics/ · settings/ · system/
│  │  └─ shared/                     # status-badge, priority-indicator, data-table, empty-state, error-state, activity-timeline
│  ├─ lib/
│  │  ├─ env.ts                      # Zod-validated env access (server)
│  │  ├─ auth/                       # roles.ts (capabilities), require-role.ts
│  │  ├─ n8n/                        # client.ts, signatures.ts (HMAC), endpoints.ts, types.ts
│  │  ├─ sheets/                     # tab-schema.ts (column order/enums), serialize.ts, formula-guard.ts
│  │  ├─ data/                       # DataSource interface + mock/ + live/ + index.ts (DATA_SOURCE switch)
│  │  ├─ domain/                     # normalize.ts, dedupe.ts, scoring.ts, rules.ts, status.ts, templates.ts, recipients.ts
│  │  ├─ validation/                 # Zod schemas per entity + API payloads
│  │  ├─ email/provider.ts           # provider boundary (send contract; implemented by n8n)
│  │  ├─ ai/                         # provider.ts, noop.ts, openai.ts
│  │  ├─ audit.ts  rate-limit.ts  logger.ts  errors.ts  ids.ts  dates.ts
│  ├─ server/                        # services orchestrating lib + n8n (companies, imports, campaigns, replies, analytics, health)
│  ├─ types/                         # entities.ts (mirrors Sheets tabs), api.ts
│  ├─ config/                        # nav.ts, constants.ts, theme.ts, tiers.ts
├─ scripts/
│  ├─ pdf-extract-to-csv.ts          # one-time, lossy fallback converter (flagged rows)
│  └─ seed-sheets.ts                 # create workbook tabs + headers (idempotent)
├─ tests/                            # unit fixtures + Playwright specs
└─ docs/                             # this documentation set
```

## 5. Route map (UI)

| Route | Purpose |
| --- | --- |
| `/` | Overview KPIs, pipeline funnel, recent activity |
| `/companies` | Searchable/sortable table, column chooser, bulk actions, export |
| `/companies/[companyId]` | Full record: contacts, reasoning, history, threads, notes, actions |
| `/categorization` | Review queue, suggestions with confidence, approve/edit/reject, bulk |
| `/pipeline` | Board by business status + table view; manual status updates (audited) |
| `/campaigns` | Campaign list/create; template editor; recipients; preview; approval; analytics |
| `/replies` | Inbound replies matched to companies, classification, suggested actions |
| `/analytics` | Segmented conversion metrics with accurate denominators |
| `/settings` | Tiers, categories, follow-up intervals, limits, rule table, status mappings |
| `/system` | Integration health, workflow runs, failures, audit log |

## 6. Theme & design tokens

DOOMFORGE command-center aesthetic. Dark-first, dense, precise.

```css
--bg:          #0A0B0D;   /* near-black app background   */
--surface:     #111318;   /* panels, tables              */
--surface-2:   #16191F;   /* hover / elevated rows       */
--border:      #24272E;   /* 1px subtle borders          */
--border-dim:  #1B1E24;
--text:        #E8EAED;
--text-muted:  #9BA1AB;
--text-faint:  #6B7280;
--accent:      #A8FF3A;   /* acid green (primary action) */
--accent-dim:  #7FCC22;
--accent-glow: rgba(168,255,58,.14);  /* sparing use only   */
--danger:  #FF4D4D;  --warn: #FFB020;  --info: #4DA3FF;  --success: #35D07F;
```

- Typography: Geist Sans (UI) + Geist Mono for IDs, emails, timestamps, numbers.
- Radius 6px; row heights compact (36–40px); tables are the primary surface.
- Semantic status colors are centralized in `components/shared/status-badge.tsx` (see docs/03 §7).
- No gradients, no oversized cards, transitions ≤150 ms, glow only on the primary CTA and active nav item.

## 7. Security model

| Control | Implementation |
| --- | --- |
| AuthN | Clerk middleware protects all `(app)` routes; API routes call `auth()` first |
| AuthZ | Roles: `admin`, `organizer`, `viewer` from Clerk `publicMetadata.role`; capability checks server-side (`can: approve, send, import, edit, export`). Never trust client flags |
| Secrets | Server env only; `lib/env.ts` Zod-validates; client bundle checked in CI for accidental `NEXT_PUBLIC_` leaks |
| n8n auth | Shared-token Header Auth (`x-df-token`, n8n-native credential) on every dashboard→n8n webhook + idempotency keys; n8n→dashboard callbacks use HMAC-SHA256 over `timestamp.rawBody` with ±5 min window. Replay-safe on writes; payloads re-validated in n8n guard nodes |
| CSRF | SameSite cookies + `Origin` check on mutating routes; server actions inherit Clerk protections |
| Sheets safety | Formula-injection guard: any cell starting with `= + - @` is prefixed with `'` before write; enum fields validated against allowlists |
| Email safety | Recipients re-validated in n8n against Sheets (approved status, valid email, not suppressed, not already sent) — client-supplied recipient lists are never trusted |
| Audit | Approvals, sends, status changes, exports, role/permission changes → System Log tab + structured app logs with `correlation_id` |
| Rate limits | Per-user limits on dashboard routes (in-memory, documented Vercel caveat) + authoritative limits inside Workflow C |
| PII | Contact lists only rendered behind Clerk; never logged in full; errors redact emails |

## 8. Reliability

- **Idempotency:** imports keyed by `import_batch_id` + deterministic `company_id`; sends keyed by `campaign_id:company_id`; reply processing keyed by Gmail `message_id`. Duplicate webhook deliveries are detected in Workflow C/A and skipped (recorded as `duplicate_ignored`).
- **Backoff:** n8n retry policy: 3 attempts, exponential (2s/8s/32s) on 429/5xx/timeouts; permanent 4xx → `Failed` with reason; transient failures land in a retry queue (n8n error workflow) surfaced on `/system`.
- **Timeouts:** dashboard → n8n 20 s default; long jobs (imports, batches) return a `job_id` and run async; Sheets writes chunked (200 rows/batch) to respect API quotas.
- **Failure UX:** every page has loading skeletons, empty states and error states; mutations fail loudly with actionable messages; a global degraded-integration banner appears when health checks fail.
- **Recovery:** Workflow F reconciles Summary vs. source tabs, detects orphan `company_id`s, missing `message_id`s, and conflicting statuses; findings logged and manually correctable in `/system`.

## 9. Mock vs live data

`DATA_SOURCE=mock|live` selects the `DataSource` implementation. Mock fixtures live only in `src/lib/data/mock/` and the UI renders a persistent `DEMO DATA` badge when active. Mock data can never be written through to Sheets (mock source has no writer). This satisfies "mock data clearly separated from production data".
