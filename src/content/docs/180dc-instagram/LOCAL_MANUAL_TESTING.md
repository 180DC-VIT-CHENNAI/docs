---
title: "Local manual testing"
description: "Local manual testing"
---

# Local manual testing

This setup runs the FastAPI application and SPA against a disposable SQLite database. It uses no
Docker, Cloudflare binding, production `.env`, SMTP provider, or live Meta API. All generated data is
under the ignored `.local/manual/` directory.

## Requirements

- Python 3.12 and `backend/.venv` with `backend/requirements-dev.txt` installed
- Node.js/npm with `frontend/node_modules` installed
- `ffmpeg` and `ffprobe`
- Ports 5173, 8000 and 9009 available on loopback

## Commands

```sh
./run-local.sh start          # migrate local SQLite, seed accounts/data and start all services
./run-local.sh tunnel         # temporary public Quick Tunnel + real Meta OAuth/Graph APIs
./run-local.sh stop           # stop only the tracked local processes
./run-local.sh status         # check frontend, API and fake Graph health
./run-local.sh init-db        # apply local Alembic migrations without resetting data
./run-local.sh accounts       # idempotently provision the two marked local accounts
./run-local.sh reset-accounts # rotate passwords for those two accounts only
./run-local.sh load-samples   # idempotently restore marked media/submission samples
./run-local.sh reset-samples # remove only submissions marked [LOCAL TEST]
./run-local.sh reset-db      # stop services and recreate only local SQLite/media/sample data
./run-local.sh test          # run backend, frontend, Worker, build and browser E2E suites; restart stack
```

The `test` command temporarily stops this manual stack because the browser suite uses overlapping
local ports, then starts it again even if a test command fails.

`start` prints account passwords on the first account setup. They are stored with mode `0600` in
`.local/manual/test-credentials.txt`; read that file if the terminal output is no longer available.
`reset-accounts` rotates both local passwords and prints the new values. Both accounts are marked
with local-only display names. The scripts refuse to modify an account at either email if it lacks
that marker. A narrowly scoped `LOCAL_MANUAL_TEST_MODE` setting allows the `.test.local` account
domain through login and current-user response validation only; it defaults to false. Public
registration and account-creation validation remain strict.

## URLs and test roles

- Frontend: <http://127.0.0.1:5173>
- API and OpenAPI docs: <http://127.0.0.1:8000/docs>
- API readiness: <http://127.0.0.1:8000/health/ready>
- Local fake Graph health: <http://127.0.0.1:9009/health>
- Fake Graph request counters: <http://127.0.0.1:9009/__state>

`admin@test.local` has the normal `ADMIN` / PL2 role and `member@test.local` has the normal `MEMBER`
/ PL1 role. The launcher stores the database at `.local/manual/portal.sqlite3` and uploaded files at
`.local/manual/media/`. The API uses the repository's Alembic migrations through the latest revision.
The scheduler runs in the backend process. The three seeded sample submissions have `[LOCAL TEST]`
captions, and no publishing jobs are seeded. Jobs created manually call only the local fake Graph.

## Media fixtures

`./run-local.sh start` creates fixtures in `.local/manual/fixtures/`:

- `test-square.jpg`: valid 1:1 image
- `test-wide.jpg`: 1800×760, requires cropping
- `test-tall.jpg`: 700×1000, requires cropping
- `test-landscape.jpg`: 1910×1000, at the supported wide boundary
- `test-valid-5s.mp4`: duration-valid MP4
- `test-invalid-1s.mp4`: too short for a Reel or carousel

The database also contains a pending carousel, an approved sample ready for manual scheduling, and a
rejected sample with feedback. All are clearly marked and remain unscheduled unless you explicitly
create a publishing job in the admin UI.

## Integrations and limits

- Instagram publishing calls are answered by the existing local fake Graph service. It simulates
  container readiness and success; it never publishes an Instagram post or fetches media externally.
- Admin OAuth redirects to the local fake Graph, which returns a mock code, token, portfolio and
  account. This exercises the callback/state/account-discovery code, not Meta consent or permissions.
- A seeded `[LOCAL MOCK]` account appears in integrations. Verify/reconnect operations against it may
  not behave exactly like Meta token introspection; account switching and publishing queue UI can be
  exercised locally.
- Email verification has no local capture service in this repository. SMTP is intentionally unset,
  so self-service registration returns the app's configured “email verification is not configured”
  response. The two manual accounts are seeded locally instead. No email is sent.
- Cloudflare Worker/D1/R2 are not started. This local manual stack tests the primary FastAPI app and
  local filesystem storage; Worker behavior remains covered by its separate local test suite.
- No production database or media services are used; no Cloudflare D1/R2 settings are read.

### Temporary tunnel and real Meta app

For manual testing against the real Meta app and Instagram account, run `./run-local.sh tunnel`.
It starts a temporary Quick Tunnel and the same isolated SQLite app, then prints the exact callback
URI to paste into Meta's Valid OAuth Redirect URIs. The URL changes after shutdown. The launcher
reads only `META_APP_ID`, `META_APP_SECRET`, and `META_CONFIG_ID` from root `.env`; it ignores that
file's database, admin, email, storage and other settings. This mode uses real Graph endpoints.
`./run-local.sh stop` stops local services and removes the tunnel container. Explicit publish actions
in this mode can create real Instagram posts; no sample publishing jobs are created. Add the callback
URI and hostname to the Meta app before OAuth. The tunnel is publicly reachable while running.
