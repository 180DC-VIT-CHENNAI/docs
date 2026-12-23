---
title: "Cloudflare Tunnel and R2 storage"
description: "Cloudflare Tunnel and R2 storage"
---

# Cloudflare Tunnel and R2 storage

The Cloudflare Tunnel service is opt-in. The default `docker compose up` stack does not start it,
and the frontend and backend remain published on loopback only; do not expose either origin port to
the public internet. The Compose default network uses `172.30.0.0/24`, with `cloudflared` fixed at
`172.30.0.10`. The frontend proxy is fixed at `172.30.0.20`; the temporary quick tunnel is fixed at
`172.30.0.11`. Set `TRUSTED_PROXY_CIDR=172.30.0.10/32` for a named tunnel or
`TRUSTED_PROXY_CIDR=172.30.0.11/32` for a quick tunnel. The backend trusts only the frontend proxy
at `172.30.0.20`. The bundled Nginx accepts forwarded client IPs only from trusted peers and replaces
`X-Forwarded-For` with the verified address before proxying to the backend.

## Setup

1. In Cloudflare Zero Trust, create a Cloudflare Tunnel and configure its public hostname to route
   to `http://frontend:8080`.
2. Copy the tunnel token into the host's `.env` file as `CLOUDFLARE_TUNNEL_TOKEN`. Do not commit or
   print the token.
3. Configure the application values below in `.env`, then start the tunnel profile:

   ```sh
   docker compose --profile cloudflare up -d
   ```

### Optional R2 media storage

The backend supports private R2 buckets through Cloudflare's S3-compatible API. Create a bucket and
an R2 API token with **Object Read & Write** permissions scoped to that bucket, then set the
following in `.env`:

```dotenv
MEDIA_STORAGE_BACKEND=r2
R2_ACCOUNT_ID=<Cloudflare account ID>
R2_BUCKET_NAME=<private bucket name>
R2_ACCESS_KEY_ID=<R2 access key ID>
R2_SECRET_ACCESS_KEY=<R2 secret access key>
```

Keep the bucket private and do not configure public access: authenticated app routes and short-lived
signed media URLs handle delivery. Keep the keys in a secret manager or permission-restricted
`.env`; never commit them. Existing local media is not migrated automatically. Copy it to the bucket
and preserve its storage keys before switching an existing database to R2.

### Worker deployment status

`cloudflare/migrations/0001_initial.sql` is a SQLite-compatible baseline generated from the current
SQLAlchemy models and checked against their table/column metadata. Migration
`0002_instagram_publish_options.sql` adds the Instagram publishing metadata columns. The Worker
serves the built frontend and its current API surface on D1 and R2: authentication, registration and
access administration, submissions and review history, notifications, media, Meta OAuth and account
management, and publishing jobs. Unknown `/api/` paths return 404. A Worker route coverage test
enumerates the frontend API calls to guard against accidental fall-through.

Worker image uploads accept normalized JPEG only, enforce byte and pixel limits, and inspect JPEG
markers without decoding image pixels. The browser normalizes PNG, WEBP, EXIF-oriented, and oversized
images before upload. This avoids the vulnerable/unpatched Pillow build available to the supported
Pyodide runtime. Marker checks do not prove that every entropy-coded JPEG scan is fully decodable;
client-side decoding and Instagram's media fetch provide additional checks. Do not restore Pillow
unless a compatible patched Worker runtime is verified. Videos use bounded MP4 box inspection. A
cron runs each minute to recover stale leases, execute due jobs, and maintain eligible tokens. Live
R2, Meta, and email provider flows still require club configuration and operator verification.

The Worker supports explicit Single post, Reel, Carousel, and Auto detect options, plus opt-in
Trial Reels and a dedicated uploaded Reel cover. The browser converts a single-video Reel to a
1080×1920 MP4 on save, letterboxing the complete source frame over black rather than cropping it.
Carousel videos retain their source aspect ratio. Video inputs must be decodable by the browser;
conversion uses H.264 and converts non-AAC audio only when browser AAC encoding is available. An
uploaded cover can be cropped to an exact 9:16 JPEG. These options live in the existing submission JSON;
the separate cover upload reuses the existing media storage model and does not require a D1 migration.
The Worker excludes that cover from carousel order and signs its local media URL for Meta. The admin
dashboard uses the existing approved-submission publishing API for direct publish, scheduling, and
job management.

The separate FastAPI deployment remains available and requires PostgreSQL. Do not point a Worker
cutover at a populated FastAPI database: records and media need a separately planned and verified
transfer. The existing club D1 schema is already present; local work must use Wrangler's local D1
emulator and must not apply remote migrations.

The `cloudflare/` Worker binds D1 and R2, serves the built frontend, and checks D1 readiness. Its
production resources are scoped to the 180DC Cloudflare account (`2d8e86c5870a28947cb3eea1e20a8d86`):
D1 database `instagram-approval-portal` (`c0f8c1e7-76ca-4742-9faa-bb92bd5d36ff`) and the existing
R2 bucket `instagram-approval-portal-media`. Migrations `0001_initial.sql` and
`0002_instagram_publish_options.sql` have been applied to this D1 database. It is clean: all 17
application tables contain zero rows (Wrangler reports 18 tables including migration bookkeeping).
The former personal-account D1 database was not changed or deleted. No PostgreSQL data was imported.
The Worker has not been deployed. The Worker requires Python 3.14.2 for its WebAssembly Argon2
dependency. Worker image uploads deliberately avoid Pillow because the supported Pyodide wheel is
unpatched: only normalized JPEGs are stored, with byte, pixel and marker checks and no server-side
pixel decoding. The supported FastAPI deployment retains server-side decode/re-encode validation.

## Local Worker and temporary tunnel

This workflow uses Wrangler's local D1 and R2 emulators only. It does not use `--remote`, access the
configured account database or bucket, or require Cloudflare credentials. It assumes the frontend
dependencies, Worker dependencies, and (for a public tunnel) `cloudflared` are installed.

For a one-command local start, run `./start-worker-local.sh` on Linux/macOS or
`start-worker-local.bat` on Windows. Both call `scripts/start_worker_local.py`. The launcher builds the
frontend, syncs the pinned Worker dependencies, creates an isolated Wrangler config and local-only
JWT key under `.local/worker/`, applies migrations with `--local`, and starts the Worker on
`127.0.0.1:8787` with local D1/R2 persistence. On the first interactive run it offers to create an
administrator in that local D1. Meta and email provider credentials remain unset, so Meta OAuth and
self-service email verification are unavailable in this local mode. Press Ctrl+C to stop; add
`--no-browser` to avoid opening the browser. It does not read `cloudflare/.dev.vars` or the production
resource IDs from `cloudflare/wrangler.jsonc`. It requires Python 3, `uv`, Node.js, and npm.

To run the steps manually instead, use:

```sh
cd frontend && npm ci && npm run build
cd ../cloudflare
uv sync
uv run pywrangler d1 migrations apply instagram-approval-portal --local
```

Run from an isolated copy of `cloudflare/` if the existing `.dev.vars` file contains values that
should not be loaded. Add only local fake settings there: a local JWT key, localhost public URL and
CORS origin, with no Meta or email credentials. Start explicitly in local mode:

```sh
uv run pywrangler dev --local --ip 127.0.0.1 --port 8787
```

Verify `http://127.0.0.1:8787/health/ready` and the local SPA. Create test accounts only in local
D1. The repository does not include a local email capture server: the Worker returns HTTP 503 for
signup when no email provider is configured. The Worker email module is tested with a fake Workers
`fetch`; these tests never deliver a message. The fake Graph server is under `e2e/` and is used by
the FastAPI Playwright suite; point the Worker's `META_GRAPH_BASE_URL` at a local fake only when
running that service explicitly. Leave real Meta and email credentials unset, and never enable real
publishing during development.

To test over an ephemeral public URL, run the Quick Tunnel in another terminal. Its origin must be
the local Worker:

```sh
cloudflared tunnel --no-autoupdate --url http://127.0.0.1:8787
```

Use its printed `trycloudflare.com` hostname only for temporary browser checks, then stop the process
to close the tunnel. Public requests can reach the local Worker while it runs, so use disposable
local data and fake provider services.

The checked-in Wrangler config names the club's existing D1 and R2 resources for deployment. Local
Wrangler emulates those bindings. Keep D1 commands explicitly local; never pass `--remote` during
development. No migration is needed for the existing club D1.

## Club deployment configuration
```

For deployment, set secrets with `uv run pywrangler secret put <NAME>` and enter each production
secret when prompted. Never reuse the local example secret. Required for authentication is
`JWT_SECRET_KEY` (at least 32 bytes); use the same `JWT_ALGORITHM` as the backend if customized.
For OAuth and publishing, set secret `META_APP_SECRET` and `META_TOKEN_ENCRYPTION_KEY`; set vars
`META_APP_ID`, `META_CONFIG_ID`, and `PUBLIC_BASE_URL`. `META_REDIRECT_URI` may be omitted when
`PUBLIC_BASE_URL` is set. `PUBLIC_BASE_URL` must be public HTTPS for publishing. For registration,
set `EMAIL_FROM_ADDRESS` and secret `RESEND_API_KEY`, or set `EMAIL_API_URL` and secret
`EMAIL_API_TOKEN`; without these, registration responds with HTTP 503. Set `CORS_ORIGINS` to the
frontend origins and optionally `FRONTEND_BASE_URL` when the OAuth return URL differs from the first
CORS origin. Configure these non-secret values as Worker vars in Wrangler or the Cloudflare
dashboard. Wrangler schedules the Worker every minute through `triggers.crons`.

The club operator should verify the target D1 before creating the first administrator. The guarded
bootstrap command below is a remote operation and is for the operator's deployment window only;
never run it as part of local testing:

```sh
uv run python scripts/bootstrap_admin.py --remote
```

It prompts for the email and password without echo, hashes the password locally, and inserts only
when the users table is empty. It never changes an existing account.

### Legacy FastAPI/Compose tunnel helper

The `./run.sh` and `run.bat` helpers below exercise the separate FastAPI/Compose deployment, not the
Cloudflare Worker workflow above. They start PostgreSQL and FastAPI and can optionally use a real
Meta Graph app; do not use them as Worker verification. Never enter real credentials or choose
publishing flows when the requirement is fake-only local testing. For a Worker Quick Tunnel, use the
local Wrangler and `cloudflared` commands above.

For FastAPI/Compose testing only, use `./run.sh` on Linux/macOS or `run.bat` on Windows. It
creates or updates `.env.localtest` with restrictive file permissions where supported, generates
local secrets, prompts without echoing passwords/tokens, starts a separate
`instagram-portal-local-test` Compose project, and smoke-tests the local administrator login. It
leaves `.env` untouched and can run the Playwright suite. After confirming, it can also send the
administrator login through the public hostname to check the tunnel end to end; the password is
sent only to that HTTPS hostname and is never printed. It requires Python 3 and Docker Compose;
Node.js is required for Playwright. Bootstrap only creates an administrator on a new database; it
never resets an existing account's password. By default, the launcher uses a temporary Cloudflare
Quick Tunnel, starts it without an account token, discovers the
`trycloudflare.com` URL from the tunnel logs, updates `PUBLIC_BASE_URL` and `CORS_ORIGINS`, then
restarts the app with those values. The generated hostname changes when a new Quick Tunnel starts;
update the Meta app's allowed redirect URI to
`<generated-url>/api/v1/integrations/instagram/oauth/callback` each time before testing OAuth.

For a stable named tunnel, decline Quick Tunnel mode. The launcher can create the tunnel, configure
its public hostname to `http://frontend:8080`, and create the proxied DNS record through the
Cloudflare API. This requires a token scoped to **Account / Cloudflare Tunnel / Edit** and **Zone /
DNS / Edit**, plus the account ID, zone ID, and zone name. The API token is prompted without echo
and never written to disk; setting `CLOUDFLARE_API_TOKEN` in the launcher's environment avoids the
prompt. The launcher stores the resulting tunnel token in the permission-restricted
`.env.localtest`. You can instead provide a token for an already configured named tunnel. The
domain must already be active in the specified Cloudflare zone. Dashboard security settings below
remain manual. The launcher enables HSTS only after it can verify HTTPS through the public
hostname. To stop the stack without deleting its data:

```sh
docker compose -p instagram-portal-local-test --env-file .env.localtest --profile quick-tunnel down
```

Set these values (replace the example hostname):

```dotenv
PUBLIC_BASE_URL=https://portal.yourclub.org
CORS_ORIGINS=https://portal.yourclub.org,http://localhost:5173
META_REDIRECT_URI=
TRUSTED_PROXY_CIDR=172.30.0.10/32
HSTS_ENABLED=true
```

`CORS_ORIGINS` must contain the public HTTPS origin first; additional explicit origins may follow.
`META_REDIRECT_URI` can remain empty to derive
`https://portal.yourclub.org/api/v1/integrations/instagram/oauth/callback`, or be set to that exact
registered callback URL. Enable `HSTS_ENABLED=true` only after HTTPS works end to end. For Worker
deployments, use the HTTP email provider settings above. The FastAPI deployment continues to use its
configured SMTP settings.

## Cloudflare dashboard settings

These settings concern the legacy FastAPI stack behind Cloudflare Tunnel. Worker hostname, TLS,
asset caching, and API routing must be configured for the Worker service itself. Dashboard-only
settings below have not been verified from the repository:

- Set the SSL/TLS encryption mode to **Full (strict)**.
- Disable Rocket Loader, auto-injected Web Analytics and any other script injection. The app's
  Content Security Policy uses `script-src 'self'` and will block injected scripts.
- Add a Cache Rule to bypass cache for `/api/*`.
- Add a WAF custom rule with action **Skip** for
  `starts_with(http.request.uri.path, "/api/v1/public/media/")` or
  `http.request.uri.path eq "/api/v1/integrations/instagram/oauth/callback"`. This avoids
  challenging Meta's media fetcher and the OAuth redirect.
- Bot Fight Mode may not be skippable on the Free plan. If Meta cannot fetch media, turn Bot Fight
  Mode off.

Cloudflare enforces its own request-body limit (100 MB on Free/Pro) and an approximately 100-second
proxy timeout. The app's video limit is 90 MiB (94,371,840 bytes), and Nginx allows 95 MiB for
multipart overhead, keeping uploads below the Cloudflare request-body limit.

## Troubleshooting

- Everyone shares one login throttle address: verify `TRUSTED_PROXY_CIDR` is the exact tunnel peer,
  `172.30.0.10/32` for named tunnels or `172.30.0.11/32` for quick tunnels.
- Meta cannot fetch media: check WAF and Bot rules, including Bot Fight Mode.
- An upload returns `413`: the file/request is over the configured upload limit.
