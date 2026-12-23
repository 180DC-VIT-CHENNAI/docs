---
title: "Phase 5 and Phase 6 verification"
description: "Phase 5 and Phase 6 verification"
---

# Phase 5 and Phase 6 verification

Checked on 2026-12-14. This report records local checks and Cloudflare resource verification. The
production Worker was not deployed, and no PostgreSQL data was copied or changed.

## Phase 5: local stability

- Backend SQLite: `backend/.venv/bin/python -m pytest -q` — 259 passed, 2 PostgreSQL-only tests
  skipped because SQLite cannot exercise those database concurrency cases.
- Backend PostgreSQL: the complete suite ran against a disposable isolated PostgreSQL 16 database
  — 261 passed, including both concurrency tests; the temporary database was removed afterward.
- Frontend: `npm test -- --run` — 37 passed across 12 files.
- Frontend production build: `npm run build` — TypeScript type-check and Vite build passed.
- Browser E2E: `E2E_PYTHON=.../backend/.venv/bin/python npm test` from `e2e/` — 2 passed. The
  suite used the fake Meta Graph API and exercised a member upload, admin approval, publishing, and
  login throttling through the real SPA and backend.
- Feature-level backend tests cover registration and verification, roles, drafts, media validation,
  resubmission, review and notifications, multiple Instagram connections and account selection,
  images, Reels, carousel publishing, scheduled jobs, retries, recovery, audit
  events, and token maintenance.
- Worker: `cloudflare/.venv/bin/python -m pytest -q` — 11 passed, 3 subtests passed after adding
  guarded first-admin bootstrap coverage. CPython import
  and compile checks passed for Worker modules.
- Wrangler: `pywrangler dev --test-scheduled` started successfully; local `/health` and scheduled
  event requests returned HTTP 200. `pywrangler deploy --dry-run` bundled the Worker and built
  frontend assets successfully.

External email delivery and live Meta OAuth, account discovery, permission grants, and real Instagram
publishing were not verified. The local `.env` has no SMTP provider or `PUBLIC_BASE_URL`; automated
publishing tests use a fake Graph server. No credentials or tokens were printed by these checks.

## Phase 6: migration and deployment state

- The production Cloudflare resources now share the 180DC organisation account
  (`2d8e86c5870a28947cb3eea1e20a8d86`). D1 `instagram-approval-portal`
  (`c0f8c1e7-76ca-4742-9faa-bb92bd5d36ff`) has both migrations applied and reports 18 tables,
  including migration bookkeeping. All 17 application tables contain zero rows, including users,
  submissions, media, connections, jobs, and notifications. The R2 bucket
  `instagram-approval-portal-media` was confirmed in the same account by an account-scoped API
  request. The old personal-account D1 database was not modified or deleted.
- The existing local PostgreSQL volume is not empty: it is at Alembic revision
  `0009_signup_access` and contains 2 users, 1 submission, 5 media records, 11 submission events,
  and 3 revoked-token records. Migration `0010_signup_email_verification` is pending; its signup
  request deletion was checked against the current source count of zero. The source database was not
  upgraded or modified.
- The associated Docker media volume contains zero files. The repository media directory contains
  one file, and it does not match any of the five database storage keys. A read-only scan of local
  Docker volumes found 0 of the 5 referenced objects. Those media objects cannot currently be
  copied to R2, so importing the submission/media rows would leave broken references. Recover the
  original media before migrating the PostgreSQL data.
- No application data was imported from PostgreSQL because its five referenced media objects are
  missing. The source PostgreSQL database remains unchanged.
- The Worker is not deployed and D1 currently has no users. A guarded
  `cloudflare/scripts/bootstrap_admin.py --remote` command now supports creating the first admin
  only when the users table is empty; it has not been run against the remote database.
- Production JWT, Meta, email-provider, and public-origin settings are not installed as Worker
  secrets/vars. The dry-run does not verify these values or contact Meta.

Do not import the source database unless its schema upgrade, media recovery, and a verified backup
are handled together. The selected clean-start plan avoids that import. Before deployment, configure
production secrets and public origins, bootstrap the first administrator, and test the live Meta and
email provider flows. Deployment remains intentionally pending.
