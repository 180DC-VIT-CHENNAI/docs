---
title: "Deployment — 180DC VIT Chennai"
description: "Deployment — 180DC VIT Chennai"
---

# Deployment — 180DC VIT Chennai

## Current topology (unchanged by this branch)

```
Cloudflare Pages (180dc-admin-frontend)
  → Vite/React SPA (apps/frontend/dist)
  → functions/_middleware.ts proxies /api/* to the admin-api Worker

admin-api Worker
  → Hono API (apps/admin-api/index.ts)
  → D1 180dc-db (DB) and newsletter-db (NEWSLETTER_DB)
  → Cron * * * * * drains email_queue
  → Spacemail SMTP at mail.spacemail.com:465 over TLS (one email provider)
  → Legacy R2 buckets for non-newsletter uploads
```

This branch adds the newsletter system and CI/CD. It does **not** move the frontend or
change DNS. The single-Worker target is a proposal in `wrangler.single-worker.toml`; the
cutover is the hosting owner's step.

## Deploy path

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
pnpm --filter admin-api exec wrangler deploy
pnpm --filter frontend exec wrangler pages deploy dist --project-name 180dc-admin-frontend
```

The GitHub Actions `Deploy` workflow runs the same commands on `main`: build, typecheck,
unit tests, verify the Worker secrets, deploy `admin-api`, then deploy the current Pages
frontend. `CI` runs the build/typecheck/tests and dry-runs both the current Worker and the
proposed single-Worker config on every pull request; it has no production credentials.

## Spacemail setup (owner)

The Worker sends email directly over TLS SMTP to `mail.spacemail.com:465`. The authenticated
mailbox and every sender address must be owned by the Spacemail account. The configured
sender is `technical@180dcvitc.org`; the Worker does not use a Nightmail or Resend fallback.

Set `SPACEMAIL_SMTP_USER` to the full mailbox address and `SPACEMAIL_SMTP_PASS` to its
mailbox password as secrets on both the Cloudflare `admin-api` Worker and GitHub Actions.
For local development, set them in the gitignored `apps/admin-api/.dev.vars`.

## Secrets

| Where | Name |
|---|---|
| Cloudflare `admin-api` Worker secret | `SPACEMAIL_SMTP_USER` |
| Cloudflare `admin-api` Worker secret | `SPACEMAIL_SMTP_PASS` |
| Cloudflare `admin-api` Worker secret | `CLERK_SECRET_KEY` |
| GitHub Actions secret | `CLOUDFLARE_API_TOKEN` (Workers + Pages edit) |
| GitHub Actions secret | `CLOUDFLARE_ACCOUNT_ID` |
| GitHub Actions secret | `SPACEMAIL_SMTP_USER` |
| GitHub Actions secret | `SPACEMAIL_SMTP_PASS` |
| GitHub Actions secret | `CLERK_SECRET_KEY` |
| Local `.dev.vars` (gitignored) | `SPACEMAIL_SMTP_USER`, `SPACEMAIL_SMTP_PASS`, `CLERK_SECRET_KEY` |

The deploy workflow fails with a named `::error::` if a GitHub Actions secret is empty or
if `wrangler secret list` does not show the two Spacemail credentials and
`CLERK_SECRET_KEY`. It never prints a secret value.

## Local development and verification

```bash
pnpm build
pnpm dev:worker          # admin-api on 127.0.0.1:8787, local D1
```

The newsletter e2e starts a local mock Spacemail SMTP server, initializes local D1, seeds
board/editor tokens, and exercises signup, duplicate/idempotency, validation, unsubscribe
request, token unsubscribe (local state), token rotation, post privacy, editor ownership,
test-send restriction, auth rejection, CORS/CSRF, OTP replay, removed-editor revocation,
attachment removal, rate limits, and SMTP sends:

```bash
bash apps/admin-api/tests/run-newsletter-e2e.sh
```

It uses only local D1 and the mock provider. It does not touch production.

## Single-Worker proposal (hosting owner)

`wrangler.single-worker.toml` is a proposal, not the deployed config. It contains no
custom domains and no DNS changes. The hosting owner must:

1. Choose the hostnames and add them as Worker custom domains/routes.
2. Delete the Pages project and its custom-domain bindings.
3. Set the Worker secrets `SPACEMAIL_SMTP_USER` and `SPACEMAIL_SMTP_PASS`.
4. Build `apps/frontend/dist` before deploying (the assets binding reads it).
5. Add the `/members` redirect and any host-specific behavior (the Worker code in this
   branch has no host-based redirect).
6. Replace the current deploy job's admin-api + Pages steps with
   `pnpm --filter admin-api exec wrangler deploy --config wrangler.single-worker.toml`.
7. Re-run the newsletter e2e against the new origin and update `SITE_URL`.

## Rollback

- Worker: deploy a previous commit; Cloudflare keeps version history.
- Pages: use the Pages dashboard to roll back to a previous deployment.
- D1: restore a backup before a destructive migration. The runtime migrations here are
  additive and wrapped in `try/catch`.
- Email: failed deliveries stay in `email_queue`; board can retry with
  `POST /api/admin/email-queue/:id/retry-failed`. There is no fallback provider.

## What cannot be verified without production access

- Real Spacemail delivery and mailbox/domain verification.
- The hosted cron trigger against production D1.
- The current Pages deployment and the proposed single-Worker cutover.
- A Cloudflare Access policy in front of the admin/send routes. The routes keep their own
  server-side token checks and are grouped so Access can be added unchanged.
