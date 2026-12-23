---
title: "Operations"
description: "Operations"
---

# Operations

## Deploying

Follow [RELEASE.md](RELEASE.md). The one-shot `migrate` service runs `alembic upgrade head`; the
backend starts only after it succeeds and never migrates itself. Configuration is documented
inline in [`.env.example`](../.env.example). Invalid or placeholder values for application
settings stop startup with a message naming the variable.

Set these for production:

| Variable | Value |
| --- | --- |
| `CORS_ORIGINS` | Public origin first; the Meta sign-in callback redirects there |
| `PUBLIC_BASE_URL` | Public HTTPS origin |
| `TRUSTED_PROXY_CIDR` | Exact HTTPS proxy peer; named Tunnel `172.30.0.10/32`, Quick Tunnel `172.30.0.11/32` |
| `BACKEND_PORT` | Loopback-only host port for direct backend health/debug access (default `8000`) |
| `EMAIL_SMTP_HOST`, `EMAIL_FROM_ADDRESS` | Required for sign-up; STARTTLS, port `EMAIL_SMTP_PORT` (587) |
| `EMAIL_SMTP_USERNAME`, `EMAIL_SMTP_PASSWORD` | Set both if your provider requires login, else neither |
| `HSTS_ENABLED` | `true` once HTTPS works end to end |
| `IMAGE_TAG` | The deployed commit (see RELEASE.md) |

## Non-root backend

The backend runs as uid/gid 10001. New installs need nothing. A `media_data` volume created by an
older root-run image must be re-owned once, otherwise uploads fail with "Permission denied":

```
docker compose run --rm --no-deps --user root --entrypoint chown backend -R 10001:10001 /app/media
```

## Dependencies

`backend/requirements.txt` (runtime) and `backend/requirements-dev.txt` (tests) are hash-locked and installed
with `--require-hashes`. To upgrade, edit the ranges in `requirements.in` / `requirements-dev.in`, then:

```
cd backend
uv pip compile --python-version 3.12 --generate-hashes -o requirements.txt requirements.in
uv pip compile --python-version 3.12 --generate-hashes -o requirements-dev.txt requirements-dev.in
```

Review the diff and let CI run before merging.

Base images in the Dockerfiles and Compose file are pinned by registry digest, and GitHub Actions are
pinned by commit SHA. Dependabot (`.github/dependabot.yml`) opens weekly pull requests for Python, npm,
Docker and Actions updates; never merge one without the full CI matrix passing. CI runs `pip-audit`
against the hash-locked runtime requirements, `npm audit --audit-level=high`, and Trivy image scans that
fail on `HIGH` or `CRITICAL` vulnerabilities with a fix available. A scanner finding is fixed by upgrading
the dependency, not by weakening the gate; document any accepted, non-fixable CVE in the pull request that
introduces the exception.

The scanner itself is locked in `backend/requirements-audit.txt` (generated from
`requirements-audit.in` the same way as the other lock files). Regenerate it when upgrading pip-audit.

## Login rate limiting

Failed sign-ins are counted per submitted email and per client IP (database-backed, so it holds across
restarts and instances). Defaults: 5 failures per email or 20 per IP within 15 minutes lock that key for
15 minutes; locked attempts get `429` with `Retry-After`, even with a correct password. A successful
login clears the email counter. See `LOGIN_*` in `.env.example`. Sign-up
(`/auth/register`) has its own counters with the same limits: every request counts, so by default the
5th for an email or the 20th from an IP within 15 minutes locks that key for 15 minutes (`429`).
People onboarding behind one shared IP can hit the second limit. `/auth/register/verify` is limited by
the Nginx auth zone and allows 5 wrong attempts per code. Unverified requests are deleted by a later
sign-up once their code has been expired for 24 hours.

The limiter needs the real client IP. The bundled Nginx overwrites `X-Forwarded-For` with the address it sees,
and honours the header from your outer HTTPS proxy only if that proxy is inside `TRUSTED_PROXY_CIDR`.
**Set `TRUSTED_PROXY_CIDR` to the exact proxy peer or the smallest known CIDR**; otherwise every user appears to come from the proxy
and the per-IP limit is shared by everyone. Known trade-off: someone who knows an email can keep that account
locked by failing repeatedly; the lock is short and self-expiring.

With the optional Cloudflare Tunnel Compose profile, Nginx trusts only the tunnel container's fixed
address: `172.30.0.10/32` for named tunnels or `172.30.0.11/32` for quick tunnels. The non-tunnel
default remains `127.0.0.1/32`. See [CLOUDFLARE.md](CLOUDFLARE.md).

## Password changes, forced rotation and sign-out

Users change their own password at `POST /api/v1/auth/change-password` (or **Password** in the navigation).
The current password is required, the new one follows the same 8–128 character rule as account creation,
and it must differ from the current password. Wrong current-password attempts count towards the same login
throttle as failed sign-ins, so this endpoint cannot be used to brute-force a password.

Administrators can reset another account with `POST /api/v1/auth/users/{id}/reset-password`. There is no UI for this. The response is
empty; the new password must be delivered out of band. A reset sets `must_change_password`, so the user can
only read their account, change the password or sign out until they choose a new one. The check is enforced
server-side (HTTP `403` with `X-Password-Change-Required: true`), not just hidden in the UI.

Changing or resetting a password stamps `users.password_changed_at`; every token carries a matching
microsecond stamp and older tokens are rejected with `401`. Existing tokens are also revoked by
`POST /api/v1/auth/logout`, which records the token's `jti` in `revoked_tokens` until its natural expiry
(expired rows are purged opportunistically).

## Session token storage and the XSS trade-off

The SPA keeps the JWT in `sessionStorage`, not a cookie: it is cleared when the tab closes and there is no
ambient cookie for another site to ride (no CSRF surface). The cost is that any script executing on this
origin can read the token, so one XSS bug is equivalent to a stolen session. `localStorage` would be worse
because it survives tab close and is shared by every tab. The token is never written to logs or URLs, has a
short lifetime (`ACCESS_TOKEN_EXPIRE_MINUTES`, 30 by default), is revoked server-side on sign-out, and is
invalidated by a password change. The main containment is the strict Content-Security-Policy described below
(`script-src 'self'`, no inline or eval, no third-party script origins), which makes injected script
execution much harder; React also escapes rendered values by default. Moving to an `HttpOnly; Secure;
SameSite` cookie with a CSRF token would remove token readability entirely and is the natural next step, but
it is a larger change and has not been made. Treat any CSP exemption that permits inline or remote scripts as a
security regression, not a convenience.

## Security headers and edge limits

The bundled Nginx sets these on the SPA shell, static assets and API responses (headers are repeated in
locations that add their own `Cache-Control`, because Nginx stops inheriting `add_header` once a location
defines one):

* `Content-Security-Policy`: `script-src 'self'` (no inline scripts, no `eval`, no third-party script
  origins), `connect-src 'self'`, `img-src`/`media-src 'self' data: blob:` for previews, `object-src 'none'`,
  `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. `style-src` is `'self'`;
  `style-src-attr 'unsafe-inline'` is allowed only for the upload progress bar's dynamic width. Re-check the SPA in a browser
  after changing the policy.
* `Permissions-Policy`: camera, microphone, geolocation, payment, USB and related sensors are disabled.
* `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Cross-Origin-Opener-Policy`.
* `Strict-Transport-Security` only when `HSTS_ENABLED=true` **and** the request arrived over HTTPS
  (`X-Forwarded-Proto: https`). Leave it `false` until TLS works end to end; it is never sent over plain HTTP.

Edge rate limits are keyed by the verified client address and return `429` (`limit_req_status 429`):

| Zone | Default | Applies to |
| --- | --- | --- |
| `api_general` | `20r/s`, burst 40 | all `/api/` |
| `api_auth` | `30r/m`, burst 10 | `/api/v1/auth/` |
| `api_media` | `10r/m`, burst 5 | multipart `POST /api/v1/submissions/{id}/media` |

Change them with `GENERAL_API_RATE`, `EDGE_LOGIN_RATE` and `MEDIA_UPLOAD_RATE` (Nginx `r/s`/`r/m` syntax). The
auth zone is intentionally looser than the application's 5-failures-per-email trigger so the API's own
`Retry-After` response is usually the one users see; it still stops a flood before it reaches Argon2.

## Observability

Application logs are one JSON object per line with `time`, `level`, `logger`, `message` and `request_id`.
Nginx forwards its generated request id as `X-Request-ID`; the backend also accepts a valid incoming id,
generates one otherwise, and returns it in every response header, so an error report can be matched to
server logs. `LOG_LEVEL` and `LOG_JSON` are configurable (leave JSON enabled in production).

`GET /metrics` exposes Prometheus metrics for job status, the oldest pending job, `NEEDS_ATTENTION`,
Meta-token days to expiry, scheduler liveness and application login 429s. Nginx explicitly returns `404` for
`/metrics`; scrape the backend on its loopback/private address. Alert rules and scrape config are in
[docs/MONITORING.md](MONITORING.md).

Sentry is disabled unless `SENTRY_DSN` is set. With a DSN, events are scrubbed before leaving the host:
authorization/cookie headers, password/secret/token fields, captions and email addresses are removed, and
`send_default_pii` is off. `SENTRY_ENVIRONMENT` and `SENTRY_TRACES_SAMPLE_RATE` (default `0.0`) are optional.

## Publishing

See [INSTAGRAM.md](INSTAGRAM.md). Publishing is asynchronous; API clients poll
`GET /api/v1/publishing/jobs/{id}`. Keep `PUBLISHING_SCHEDULER_ENABLED=true` in production.

## Backups, retention and operator commands

- Backups, restore, the CLI and account administration: [RUNBOOK.md](RUNBOOK.md).
- Retention (opt-in, off by default): [DATA_AND_PRIVACY.md](DATA_AND_PRIVACY.md).
- Metrics and alerts: [MONITORING.md](MONITORING.md).

Keep secrets in a secret manager. Without `META_TOKEN_ENCRYPTION_KEY`, stored Meta tokens cannot
be decrypted even after a successful database restore.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`:

- backend tests on SQLite, and again on PostgreSQL 16 (including the concurrency tests);
- a migration upgrade, one-step downgrade and upgrade on PostgreSQL 16;
- frontend tests and build;
- Playwright end-to-end tests against a fake Graph API;
- `pip-audit` and `npm audit`;
- production image builds, a non-root check and Trivy scans.

`TEST_DATABASE_URL` is refused unless the database name contains `test`.
