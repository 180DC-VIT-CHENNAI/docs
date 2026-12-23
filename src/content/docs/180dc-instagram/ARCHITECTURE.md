---
title: "Architecture"
description: "Architecture"
---

# Architecture

## Deployments

```
Club browser ── Worker (SPA assets + API) ── D1
                          │                  └── R2 media
                          ├── Meta Graph API
                          └── email provider

Alternate browser ── HTTPS proxy ── Nginx + SPA ── FastAPI ── PostgreSQL
                                                            └── local media or R2
```

The club deployment target is the Worker in [CLOUDFLARE.md](CLOUDFLARE.md). The FastAPI/PostgreSQL
Compose stack remains a separate deployment option; the subsequent Compose-specific notes in this
document describe that alternate stack. The Worker runs scheduled publishing and token maintenance
from its one-minute Cron Trigger rather than an in-process thread.

Compose services for the alternate stack: `db`, `migrate` (one-shot), `backend` (one replica) and
`frontend`. The FastAPI backend sends sign-up verification codes through SMTP (STARTTLS) and runs
its publishing scheduler as a thread.

## Code layout

| Path | Contents |
| --- | --- |
| `backend/app/api/` | HTTP routes and authorization dependencies |
| `backend/app/core/` | Settings, password/token security, logging |
| `backend/app/models/`, `schemas/` | SQLAlchemy models, request/response schemas |
| `backend/app/services/` | Media validation, storage, login throttle, email, retention, metrics, Instagram |
| `backend/app/cli.py`, `backup_crypto.py` | Operator commands, backup encryption |
| `backend/migrations/` | Alembic revisions |
| `cloudflare/src/` | Worker routes, D1/R2 access, Meta integration and Cron scheduler |
| `cloudflare/migrations/` | SQLite-compatible D1 schema history |
| `frontend/src/` | `pages/`, `components/`, `lib/` (API client, router, session) |
| `frontend/nginx/` | Proxy template and security headers |
| `e2e/` | Playwright tests and fake Graph API |
| `scripts/` | Backup, verify, restore and smoke test |

## Roles and access

- Members create submissions and see only their own. Another member's IDs return `404`.
- Administrators read all submissions, review them, publish, manage account access and manage
  Instagram connections. Members edit only their own drafts; administrators
  can edit approved submissions that have no publishing job.
- While a forced password change is pending, a user can only read their account, change the
  password or sign out.

New accounts come from administrator creation, the `create-admin` command, the bootstrap
variables, or sign-up. Sign-up first emails a code; the user submits it and chooses a password. A
whitelisted email then creates a member immediately and consumes the whitelist entry; any other
request waits for approval. Only an HMAC of the code is stored, keyed with `JWT_SECRET_KEY`, so
rotating that key invalidates outstanding codes. Administrators can whitelist one email or a CSV:
an `email` column, or one address per row in the first column.

## Submission lifecycle

| From | Action | To |
| --- | --- | --- |
| (new) | create | `DRAFT` |
| `DRAFT`, `CHANGES_REQUESTED` | owner submits (caption and at least one media item) | `PENDING` |
| `PENDING` | admin approves | `APPROVED` |
| `PENDING` | admin rejects (feedback required) | `REJECTED` (final) |
| `PENDING` | admin requests changes (feedback required) | `CHANGES_REQUESTED` |

Owners can edit `DRAFT` and `CHANGES_REQUESTED`. Reviewers are administrators: they cannot change
content while a submission is `PENDING`, but can edit the caption or replace media after approval
until a publishing job exists. A review is a conditional update, so of two
concurrent decisions one succeeds and the other gets `409`. The decision, audit event and owner
notification are committed together. Publishing does not change the submission status; its state
is held on the publishing job.

Notification types: `APPROVED`, `REJECTED`, `CHANGES_REQUESTED` and, for administrators,
`INSTAGRAM_ACTION_REQUIRED`.

## Media

- JPEG, PNG, WEBP and MP4. Defaults: 10 MB per image, 90 MB per video, 10 items per submission,
  40,000,000 pixels per image, 2,200-character captions.
- PNG and WEBP are converted to JPEG on upload; transparency is flattened onto white.
- Content must match the declared type. The FastAPI backend decodes images with Pillow; Worker image
  uploads accept normalized JPEG and inspect bounded JPEG metadata without decoding image pixels.
  Videos are probed with FFprobe under a timeout. Filenames are display-only; storage keys are random.
- Files live in `MEDIA_STORAGE_DIR` (`/app/media` volume) by default, or in a private Cloudflare R2
  bucket when `MEDIA_STORAGE_BACKEND=r2`. They are never served publicly. The SPA fetches them with
  the bearer token. Meta fetches approved media through short-lived signed URLs.
- `StorageBackend` (`services/storage/base.py`) is the seam for another storage provider.

## Frontend routes

| Route | Access |
| --- | --- |
| `/`, `/notifications`, `/account/password` | Signed in (`/` shows the dashboard for the role) |
| `/submissions`, `/submissions/new`, `/submissions/{id}`, `/submissions/{id}/edit` | Signed in (in the member navigation) |
| `/admin`, `/admin/review`, `/admin/submissions/{id}` | Admin |
| `/admin/integrations`, `/admin/access` | Admin |

Sign-in and sign-up are shown to signed-out visitors on any route.

## Migrations

| Revision | Change |
| --- | --- |
| `0001_initial_users` | Users |
| `0002_submissions_media` | Submissions, media, audit events |
| `0003_admin_review_notifications` | Review fields, notifications |
| `0004_instagram_publishing` | Meta connections, accounts, publishing |
| `0005_production_hardening` | Job leases, token lifecycle |
| `0006_login_throttles` | Login rate limiting |
| `0007_password_sessions` | Password change and token revocation |
| `0008_remove_webhooks` | Removes webhook tables (destructive) |
| `0009_signup_access` | Sign-up requests and email whitelist |
| `0010_signup_email_verification` | Verification fields; deletes all pending sign-up requests |
