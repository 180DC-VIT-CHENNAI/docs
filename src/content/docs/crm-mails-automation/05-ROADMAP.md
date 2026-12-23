---
title: "05 — Implementation Milestones & Acceptance Tests"
description: "05 — Implementation Milestones & Acceptance Tests"
---

# 05 — Implementation Milestones & Acceptance Tests

Ground rules: the project stays runnable after every phase; every phase ends green on `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Mocked vs real functionality is labelled in the UI and in this document. No real outreach email, no external production data changes, no deployment without explicit authorization.

## Phase 0 — Decisions & inputs (current)

Deliverables: this documentation set, `.env.example`, open questions resolved.
Acceptance: team confirms (1) source data path — original XLSX/CSV vs. lossy PDF converter; (2) which integrations exist today; (3) tier definitions sign-off (brochure vs. spec boundary values).

## Phase 1 — Foundation

Build: Next.js (App Router, TS strict) + Tailwind + shadcn/ui + Lucide; Clerk auth with `admin/organizer/viewer` roles; app shell (sidebar: Overview, Companies, Categorization, Outreach Pipeline, Email Campaigns, Replies and Follow-ups, Analytics, Settings; topbar: global search, notifications, profile, quick-action); DOOMFORGE theme tokens (docs/02 §6); layout shell with mock `DataSource`, DEMO badge; loading/empty/error state primitives; env validation module; test tooling.

Acceptance tests:
1. `npm run dev` → all 8 routes render with fixture data behind Clerk sign-in; signed-out users are redirected.
2. Unauthorized role cannot see admin-only controls (approve/send) — both in UI and via API 403.
3. Theme matches spec: near-black surfaces, acid-green accent, dense tables, no gradients.
4. `DATA_SOURCE=live` without n8n configured → pages render a clear degraded state, no crash.
5. Client bundle contains no server secrets (CI grep allowlist check).
6. `npm test` covers theme-agnostic domain stubs (empty), lint/typecheck/build green.

## Phase 2 — Company management (works without any integration)

Build: CSV/XLSX upload; multi-sheet inspection; column-mapping wizard (auto-suggested mappings); preview with validation; normalization library (emails, names, URLs, phones, empty fields); deterministic `company_id`; dedupe with outcome report (total, valid, missing email, duplicates, invalid, needs review); company table (search, sort, filters, column selection, pagination, bulk categorize/assign, CSV export); company profile page; categorization review queue UI (approve/edit/reject/bulk) operating on local fixtures; XLSX/CSV fixture files replicating the real dataset's defects (duplicates, misalignment, scientific-notation phones, missing emails).

Acceptance tests:
1. Importing the fixture file reproduces the exact expected report counts (golden-file test).
2. Re-importing the same file → 0 inserts, all rows `duplicate_skipped`; IDs stable across runs.
3. A row with email + second row same email different company spelling → single record, `name_mismatch` issue flagged, nothing silently deleted.
4. Invalid emails and missing-email rows are counted and viewable, never imported silently.
5. Same company with two different emails → two contact rows, grouped in UI.
6. Formula-injection payload (`=IMPORTRANGE(...)`) in any imported cell is neutralized on export/preview.
7. If the original workbook is unavailable: fallback converter output is clearly labelled lossy, every uncertain row `needs_review`, phones omitted.
8. Export round-trips without data loss of app fields.

## Phase 3 — Google Sheets integration

Build: `scripts/seed-sheets.ts` (idempotent workbook/tab/header creation); n8n Workflows A + F + `company-read`/`company-write`/`system-read`; HMAC client + replay window; job-based import flow; reconcile job; `/system` health page v1; audit logging to `G_SystemLog`.

Acceptance tests (against a **test workbook**, never production):
1. Dashboard edit → appears in the correct tab/row within one reconcile cycle; audit row written.
2. Manual spreadsheet row insert/reorder/delete does not break any ID association; reconcile detects drift.
3. Replayed signed webhook → no duplicate rows/logs (idempotency).
4. Tampered signature or stale timestamp → 401, nothing written.
5. n8n stopped mid-flow: UI degrades gracefully; once restarted, retry completes the job with no duplicates.
6. Seed script run twice → no duplicated tabs/headers.

## Phase 4 — Categorization & prioritization

Build: deterministic rule table (`classification_rules_v1`) seeded for the real dataset (gifting/stationery/trophy/print vendors, edtech, dev tools, cloud, media, F&B, fintech…); JSON rules interpreter shared by app + n8n Code node; Workflow B; priority score v1 (component-wise, confidence, reason, evidence); optional AI provider (noop default; LLM only for ambiguous rows, output constrained to enums, `Unknown` allowed); review queue wired to live data; manual overrides audited.

Acceptance tests:
1. Rule evaluation passes golden fixture tests (≥30 labelled rows across categories; no fabricated capabilities — unknown stays `Unknown / Needs review`).
2. Suggestions store score/confidence/reason/evidence separately and are 100% editable.
3. Approving a suggestion sets `Ready for Review`; it **never** queues or sends email by itself.
4. `AI_PROVIDER=none` → complete functionality, zero AI calls.
5. Bulk approve of >100 rows works chunked, reports per-row failures.

## Phase 5 — Email automation

Build: template editor with variable whitelist + strict renderer (unresolved variables abort); recipient resolver (filters by industry/partnership/priority/status; excludes duplicates, invalid, suppressed, already-sent-for-campaign); per-recipient preview; campaign approval gate (role + record in Sheets); Workflow C with all server-side re-validation; test mode (all mail to `default_test_inbox`); batch limits + sending windows; pause/cancel; per-attempt activity logging; provider boundary documented; suppression checks.

Acceptance tests:
1. Sending is impossible without `approved_by/approved_at` on the campaign — API attempt returns 403 even with a valid session of insufficient role.
2. Test-mode batch: exactly the test inbox receives mail; `is_test=TRUE` rows excluded from analytics.
3. Replayed batch webhook → 0 additional emails; per-recipient idempotency proven by test.
4. Recipients list cannot include unapproved/suppressed/invalid rows even if the client forges IDs.
5. Every attempt (success/error) has an Outreach Log row with correlation id; Sheets formulas in template output are neutralized.
6. Daily/hourly limits and sending window enforced; exceeded batch re-queues, does not drop.
7. **No real prospect is contacted during tests** (hard budget: only team-owned test mailboxes).

## Phase 6 — Replies & follow-ups

Build: Workflow D (Gmail poll, thread/message matching, dedupe, classification incl. unsubscribe + out-of-office rules, manual-review queue, callback); replies UI (matched company, original outreach, classification, confidence, suggested action, human-review gates for negotiations/ambiguous/unusual); Workflow E (eligibility, drafts, `Follow-up Due`, optional auto-send disabled by default).

Acceptance tests:
1. Reply from test mailbox → matched to correct company and thread within one poll cycle; status `Replied`; history shows full thread.
2. Duplicate Gmail events → processed once.
3. Forwarded/unrelated mail and ambiguous multi-company threads → `Needs Manual Review`, no status change.
4. Unsubscribe reply → `suppressed=TRUE`; subsequent Workflow C batch skips that address.
5. Negotiating/declined/interested classifications require confidence ≥ threshold or human confirmation; AI alone can never set `Confirmed`.
6. Follow-up eligibility matrix passes unit tests (replied/bounced/declined/negotiating/unsubscribed all skipped by default).
7. `auto_send=false` → follow-ups are drafts only; flipping to true requires an audited settings change.

## Phase 7 — Analytics & production readiness

Build: Overview + Analytics from real records (sent vs delivered vs replied denominators kept distinct; segments by industry/partnership/priority/campaign/owner; pipeline conversion rates; owner leaderboard); `/system` integration health v2 (workflow runs, errors, retry queue, alerts); operational docs (deployment, credential setup, n8n import/config, runbook, disaster recovery); failure-mode tests.

Acceptance tests:
1. Analytics numbers equal a hand-computed fixture truth set (golden test) — no hardcoded metrics anywhere.
2. Killing n8n → all pages remain usable with stale-data banner; reconnection recovers automatically.
3. Chaos tests pass: duplicate webhooks, out-of-window sends, sheet row deletion, malformed import, expired n8n token.
4. Audit log answers "who approved/sent/exported what and when" for every seeded event.
5. A fresh developer can complete setup from `docs/06-OPERATIONS.md` + `.env.example` alone.
6. Definition of Done items 1–12 (product spec §13) each demonstrated with a test or documented manual procedure.

## Cross-cutting test assets

- `tests/fixtures/`: golden import fixture (mirrors real defects), classification fixture, scoring fixture, analytics fixture, webhook replay payloads (signed + tampered).
- Playwright: sign-in gate, import wizard happy path, approve→test-send journey, reply→status journey (against test workbook only).

## Out of scope for MVP (explicitly)

- Multi-event support, A/B template testing, non-Gmail providers (interface exists; implementation later), public-facing pages, mobile apps, PDF import in the product UI (one-time script only), automatic AI-driven negotiation.
