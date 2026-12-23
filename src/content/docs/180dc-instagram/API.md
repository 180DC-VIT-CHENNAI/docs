---
title: "HTTP API"
description: "HTTP API"
---

# HTTP API

The club deployment uses the Cloudflare Worker implementation. This reference describes the shared
application API surface; FastAPI-specific operational details are identified below. Authenticate with
`Authorization: Bearer <token>`. Request and response schemas are in the interactive docs at
`http://localhost:8000/docs` (FastAPI only; Nginx does not proxy them). The Worker serves the SPA
and API from one origin, so browser API calls do not need cross-origin access. Unknown Worker API
paths return 404.

Access: **Public**, **User** (signed in), **Owner** (the submission's author), **Admin**.

## Health and metrics

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | Liveness |
| GET | `/health/ready` | Public | Database reachability and scheduler state |
| GET | `/metrics` | Network-restricted | Prometheus metrics (FastAPI only) |

## Authentication and accounts

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Email a verification code (`email`, `full_name`) |
| POST | `/auth/register/verify` | Public | Confirm it (`email`, `code`, `password`) |
| POST | `/auth/login` | Public | Get a token |
| GET | `/auth/me` | User | Current profile |
| POST | `/auth/change-password` | User | Change password; returns a new token |
| POST | `/auth/logout` | User | Revoke the token |
| GET, POST | `/auth/users` | Admin | List or create users |
| POST | `/auth/users/{id}/reset-password` | Admin | Set a temporary password (`new_password`) |
| GET | `/auth/access/requests` | Admin | Verified sign-ups awaiting approval |
| POST | `/auth/access/requests/{id}/approve` | Admin | Approve |
| DELETE | `/auth/access/requests/{id}` | Admin | Reject |
| GET, POST | `/auth/access/whitelist` | Admin | List or add whitelisted emails |
| POST | `/auth/access/whitelist/import` | Admin | Import a CSV (field `file`, max 1 MB) |
| DELETE | `/auth/access/whitelist/{email}` | Admin | Remove |

`/auth/register` always returns the same `verification_required` response whether or not an account
or verified request already exists. The message is intentionally generic; an email is attempted
in either case. FastAPI uses configured SMTP; the Worker uses its configured HTTP email provider. It
returns `429` when rate limited or `503` if email cannot be sent.
`/auth/register/verify` returns `approved` (whitelisted) or `pending`. A code has 8 digits, lasts
15 minutes and allows 5 wrong attempts.

## Submissions and media

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/submissions` | User | Create a draft |
| GET | `/submissions` | User | List (`status`, `q`, `page`, `page_size`); admins see all |
| GET | `/submissions/stats` | User | Counts by status |
| GET | `/submissions/limits` | User | Upload and caption limits |
| GET | `/submissions/{id}` | Owner, Admin | Detail and history |
| PATCH | `/submissions/{id}` | Owner, Admin* | Update caption |
| POST | `/submissions/{id}/submit` | Owner | Send for review |
| POST | `/submissions/{id}/review` | Admin | `action`: `APPROVE`, `REJECT`, `REQUEST_CHANGES`; `feedback` |
| POST | `/submissions/{id}/media` | Owner, Admin* | Upload (`multipart/form-data`, field `file`) |
| DELETE | `/submissions/{id}/media/{media_id}` | Owner, Admin* | Remove media |
| PUT | `/submissions/{id}/media/{media_id}` | Admin* | Replace media (field `file`) |
| PATCH | `/submissions/{id}/media/order` | Owner, Admin* | Reorder (`media_ids`) |
| GET | `/submissions/{id}/media/{media_id}/file` | Owner, Admin | Bytes, with range support |

\* Administrators: on `PENDING` submissions or unpublished `APPROVED` submissions, and only while
there is no publishing job. Pending edits retain `PENDING` status and are included in the audit
history.

`PATCH /submissions/{id}` accepts `publish_options` alongside `caption`. Relevant fields include
`post_type` (`null`, `SINGLE_IMAGE`, `REEL`, or `CAROUSEL`), `trial_reel` (boolean),
`cover_media_id` (the separately uploaded image media ID), and `cover_url` (HTTPS alternative).
An uploaded cover must refer to an image attached to the submission, is excluded from post media
ordering, and cannot be combined with `cover_url`. Trial Reel publishing sends Meta's manual
graduation parameter when selected.

## Notifications

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/notifications` | User | List (`unread_only`, `page`, `page_size`) |
| GET | `/notifications/unread-count` | User | Unread count |
| PATCH | `/notifications/{id}` | User | Mark read or unread |
| POST | `/notifications/read-all` | User | Mark all read |

## Instagram connections

All under `/integrations/instagram`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/status` | Admin | Configuration, connections and accounts |
| POST | `/oauth/start` | Admin | Get the Meta authorization URL |
| GET | `/oauth/callback` | One-time state | Meta redirect target |
| GET | `/accounts` | Admin | List accounts |
| POST | `/accounts/{id}/select` | Admin | Choose your default account |
| POST | `/connections/{id}/verify` | Admin | Check a connection |
| POST | `/connections/{id}/reconnect` | Admin | Restart authorization |
| POST | `/connections/{id}/disconnect` | Admin | Disconnect |
| POST | `/connections/{id}/maintain` | Admin | Run token maintenance now |
| GET | `/connections/{id}/events` | Admin | Connection audit history |

## Publishing

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/publishing/submissions/{id}` | Admin | Publish or schedule (`account_id`, `scheduled_for`, `idempotency_key`) |
| GET | `/publishing/jobs` | Admin | List (`submission_id`, `status`, `page`, `page_size`) |
| GET | `/publishing/jobs/{id}` | Admin | Status, containers and events |
| POST | `/publishing/jobs/{id}/retry` | Admin | Retry an eligible job |
| POST | `/publishing/jobs/{id}/cancel` | Admin | Cancel a job that is not running |
| POST | `/publishing/jobs/{id}/resolve` | Admin | Decide a `NEEDS_ATTENTION` job |
| GET | `/public/media/{submission_id}/{media_id}` | Signed URL | Approved media for Meta |
