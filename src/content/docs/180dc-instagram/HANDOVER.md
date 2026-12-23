---
title: "Handover"
description: "Handover"
---

# Handover

## Status

The club deployment target is the Cloudflare Worker with D1 and R2, described in
[CLOUDFLARE.md](CLOUDFLARE.md). The FastAPI/PostgreSQL Compose deployment remains a separate option
and its local tunnel launcher does not test the Worker. The Worker has not been deployed by this
work. Account configuration and external provider verification remain with the club operator.

## Previous FastAPI verification (2026-12-13)

| Check | Result |
| --- | --- |
| Backend tests, SQLite | 241 passed, 2 skipped (PostgreSQL-only) |
| Backend tests, PostgreSQL 16 | 243 passed |
| Migrations on PostgreSQL 16 | upgrade, downgrade one step, upgrade, `alembic check` clean |
| Frontend tests and production build | 36 passed; build succeeded |
| End-to-end browser tests (fake Graph API) | 2 passed |
| Dependency audits | `pip-audit` and `npm audit --audit-level=high` clean |
| Production images | Both built; backend non-root check passed; Trivy found no HIGH/CRITICAL vulnerabilities |
| Isolated Compose handoff | Smoke, encrypted backup, backup verification and restore passed |
| Public-tunnel upload | Operator confirmed authenticated member upload succeeded |
| Real SMTP sign-up and verification | Operator-confirmed passed; not independently observed |
| Meta OAuth and real Instagram test post | Operator-confirmed passed; not independently observed |

The temporary public tunnel and isolated Compose stack were stopped and their test volumes and
temporary credentials removed after testing.

## Known limitations and issues

### Fix or accept before going live

- **FastAPI sign-up needs SMTP.** Without `EMAIL_SMTP_HOST` and `EMAIL_FROM_ADDRESS`, every sign-up
  returns `503`, including whitelisted ones. Only STARTTLS is supported, not implicit TLS (port 465).
- **Worker sign-up needs an HTTP email provider.** Without `EMAIL_FROM_ADDRESS` and `RESEND_API_KEY`
  or `EMAIL_API_URL` plus `EMAIL_API_TOKEN`, every sign-up returns `503`. The local Worker has no
  email capture service configured; fake-fetch unit tests validate provider requests without
  sending messages.
- **Registration responses are generic.** `/auth/register` returns the same response for existing
  and new addresses; rate limits still bound email delivery and probing.

### Accounts

- No UI for password reset or user deactivation. Reset has an API endpoint; deactivation and role
  changes need SQL (see [RUNBOOK.md](RUNBOOK.md)).
- No self-service "forgot password", MFA or breached-password check. Email is verified at sign-up
  only; accounts created by an administrator, the CLI or bootstrap are not verified.
- Applicants are not emailed when an administrator approves or rejects them.
- Submissions cannot be deleted by users. Only individual media can be removed while a submission
  is editable.
- The session token is in `sessionStorage` (see [OPERATIONS.md](OPERATIONS.md)).

### Publishing

- PNG and WEBP uploads are converted to JPEG, and oversized JPEGs are recompressed or resized
  without cropping to meet Instagram's 8 MB image limit when possible. Uploads that cannot be
  compressed are rejected. PL1 members are shown image ratios as soon as files are selected and
  must crop each image outside the 4:5 to 1.91:1 range before submission. The final crop is a JPEG;
  EXIF orientation is applied. The API independently validates server-inspected image dimensions,
  carousel item counts, video format, and video duration at submission and approval. Admins can
  edit pending submissions and correct unpublished approved submissions while no publishing job
  exists. Single-video Reels are converted in the browser to a 1080×1920 MP4 with a black background
  and the full source frame preserved; carousel video keeps its aspect ratio. Conversion depends on
  the browser being able to decode the source and encode H.264, and AAC when the source audio is not
  already AAC. Separate Reel covers can be cropped and saved at an exact 9:16 ratio.
- Reviewers are administrators. Pending submission edits retain `PENDING` status and create audit
  entries for caption, media, and order changes.
- Carousels are limited to 10 items at publish time. Raising `MAX_MEDIA_PER_SUBMISSION` above 10
  allows submissions that cannot be published.
- A submission gets one publishing job. A job that failed with a non-transient error may be
  impossible to retry, and no replacement job can be created.
- Approval is single-level; notifications are in-app only.

### Scale and infrastructure

- One backend instance by design: the scheduler runs in-process.
- Media is on a local volume. There is no object storage, virus scanning, transcoding or
  thumbnails.
- `/health/ready` returns `200` even when the scheduler has stopped; alert on the metric.
- The default video upload limit is 90 MiB and Nginx allows 95 MiB for multipart overhead, below
  Cloudflare's 100 MB request limit. Raising `MAX_VIDEO_SIZE_BYTES` requires checking both limits.

## Takeover checklist

### Ownership to transfer

- [ ] Repository, CI and Dependabot pull requests.
- [ ] Production and staging hosts, DNS and TLS certificates.
- [ ] Meta app, Business Portfolio and Instagram account access.
- [ ] Off-host backup storage, the SMTP provider and sender domain, and the Sentry project if used.
- [ ] Secrets, through a secret manager: `POSTGRES_PASSWORD`, `JWT_SECRET_KEY`,
      `EMAIL_SMTP_PASSWORD`, `META_APP_SECRET`, `META_TOKEN_ENCRYPTION_KEY`, `BACKUP_ENCRYPTION_KEY`.
- [ ] Rotate the secrets the outgoing team knew. See [RUNBOOK.md](RUNBOOK.md); rotating the token
      encryption key means reconnecting Instagram.
- [ ] Remove or deactivate the outgoing team's accounts.

### Worker setup for the club operator

- [ ] Verify Worker D1 and R2 bindings point to the club's existing resources. No staging resources
      or migration are part of this work.
- [ ] Configure the club hostname, DNS routing and TLS for the Worker and its assets.
- [ ] Set Worker secrets: `JWT_SECRET_KEY`, `META_APP_SECRET`, `META_TOKEN_ENCRYPTION_KEY`, and the
      selected email provider token.
- [ ] Set `PUBLIC_BASE_URL`, `CORS_ORIGINS`, and `FRONTEND_BASE_URL` to the final HTTPS origins.
- [ ] Configure the email provider and verified sender; verify delivery and monitoring.
- [ ] Configure Meta app/OAuth redirect URI, permissions, Business Portfolio access and App Review.
- [ ] Create/verify the first administrator only after confirming the target D1.
- [ ] Establish D1/R2 backups and test recovery; configure Worker monitoring, logs and alerts.
- [ ] Review privacy/retention requirements and confirm appropriate cleanup settings.

Do not run migrations against the club D1 as part of this handoff; the configured schema is already
present. Do not use real publishing or email while validating the local Worker workflow.

### Pending submission administration

Administrators can open pending submissions in the existing media editor from the review detail page. Caption and media changes are saved while retaining `PENDING` status. The audit stream stores the actor, timestamp, and a description for each caption/media/order edit. Server authorization restricts these mutations to admins, pending submissions (plus the existing unpublished approved correction path), and no publishing job. Member status rules remain unchanged. Media still uses the existing validated upload pipeline and Instagram approval checks.

Crop state is scoped to the active image and crop output is immediately materialized into that image's upload file. The editor initially fits the full source image and zoom remains user controlled.

The editor now also includes explicit post format selection, Trial Reel opt-in, a separate uploaded
Reel cover field, Feed/Profile grid previews, carousel navigation, and a reduced-motion-aware 3D
preview stage. The uploaded cover is excluded from carousel order and post format checks. These UI
previews are approximate and do not read the live Instagram profile. Trial Reel API availability
remains subject to Meta's connected-account permissions.

The admin dashboard also lists recent approved submissions and opens the existing account-select,
publish-now, schedule, retry, and cancel controls inline. Publishing remains restricted by the same
Worker authorization and approved-submission checks.

### Local verification for Worker handoff (2026-12-15)

- Backend: 258 passed, 2 skipped; 4 existing Starlette deprecation warnings.
- Frontend: 52 passed; TypeScript check and production build succeeded.
- Cloudflare Worker: 80 passed, 5 subtests passed; Python compile check succeeded.
- Playwright E2E: 3 passed against the local FastAPI test server and fake Graph API; no real Instagram publishing or email. Used alternate local ports because an existing fake Graph API process already occupied the default test port.
- The prior Worker handoff used only local D1/R2 emulation and a temporary Quick Tunnel for readiness, SPA, login, profile, and draft checks. For this feature migration, the new post-format, cover upload, Trial Reel, and dashboard changes passed the local suites. Tunnel retesting is recorded below. Do not use remote bindings.
- Temporary Quick Tunnel retest (2026-12-15): local Worker health and SPA returned HTTP 200; disposable local admin and member API and browser login/profile checks passed. The admin Instagram status reports configured publishing and zero connected accounts. OAuth start builds a Meta authorization URL whose callback matches the temporary tunnel. The Meta app must allowlist that exact temporary callback before account connection; the hostname changes when the tunnel restarts. Only Meta app/encryption variables were loaded from the operator's ignored `.env` into ignored `.local/worker/.dev.vars`; no email variables were loaded. No Instagram post was sent during these checks. The local test credentials and tunnel are temporary and must be discarded/stopped after operator testing.
- Frontend and E2E `npm audit`: zero vulnerabilities. `pip-audit` on backend runtime and dev lock files: no known vulnerabilities. Trivy 0.77.0 repository dependency scan (including dev dependencies): no HIGH/CRITICAL findings. Production frontend image: zero HIGH/CRITICAL findings.
- Backend image (Debian 13.8): a fresh Trivy 0.77.0 scan on 2026-12-15, including unfixed findings, reports 3 CRITICAL and 71 HIGH Debian OS package records (74 package/CVE records) and no Python package findings. The CRITICAL records are `libmbedcrypto16` (`CVE-2026-115490`, `CVE-2026-116375`) and `libxml2` (`CVE-2026-6653`). HIGH records include `util-linux`/`bsdutils`, `expat`, `sqlite3`, `cJSON`, ncurses, X11, and related runtime libraries. Trivy reports no fixed Debian package version for these findings. A fresh `apt-get update` followed by `apt-get -s upgrade` in the built image reported 0 upgrades. Debian's tracker still lists the relevant Debian 13 (Trixie) packages as vulnerable or without a Debian security update; some fixes are only present in Debian testing. No supported base-image change was identified that safely resolves the complete set, so do not switch production to testing, pin unverified packages, or suppress findings. Rescan after Debian publishes fixes or the supported Python image digest changes. See the [Debian Security Tracker](https://security-tracker.debian.org/tracker/). The production frontend image is clean. The frontend development image has 87 HIGH/CRITICAL findings in dev tooling, all with a fixed version available; it is not included in deployment. Do not suppress these findings; update and rescan the dev toolchain separately if that image is shipped or exposed.
- Reviewed the official Python 3.12 slim/trixie image line: the configured digest is already the current Debian 13 line. A Python runtime-only change would not change the affected Debian packages, and no supported base change was evidenced to reduce these findings. Keep the pinned image; rescan when Debian publishes fixes or the image digest changes.
- Compose production, development, and staging configurations validate with local placeholder values. Backend, frontend production, and frontend development images build. Their runtime UIDs are 10001, 101, and 1000 respectively.
- The Worker has not been deployed. No Cloudflare account settings, production Worker, DNS, remote D1/R2, or remote migrations were accessed. At the operator's request, Meta app/encryption variables from the local `.env` were loaded only into the local Worker; no email variables were loaded. The only public endpoint used was the temporary Quick Tunnel to the local Worker.

### Additional local deployment readiness recheck (2026-12-15)

- Backend SQLite tests: 258 passed, 2 skipped; frontend: 53 passed; Worker: 81 passed, 5 subtests passed; fake-service Playwright E2E: 3 passed. Frontend production build and Worker Python compile check passed. No live Instagram post or email was sent.
- `pip-audit` (run through temporary `uvx`) found no known vulnerabilities in backend runtime/development requirements or the Cloudflare Worker lockfile. Frontend and E2E `npm audit --audit-level=high` each found zero vulnerabilities.
- Docker 29.10.1 and its local daemon were available. All Compose production, development, and staging configurations validated with `.env.example` plus a placeholder staging URL. The earlier “Docker unavailable” message was incorrect: the check ran from `frontend/`, and its fallback treated a Compose path/interpolation failure as a missing executable.
- Both production images rebuilt locally from current package feeds. The backend image installs hash-pinned pip 26.3.1 and setuptools 84.1.0 for dependency installation, then removes both build tools from the runtime image. The final backend import smoke check passed; the runtime UID is 10001. The frontend image's npm install reported zero vulnerabilities; its runtime UID is `nginx`.
- Trivy 0.77.0 raw scan of the rebuilt backend image reports 3 CRITICAL and 71 HIGH Debian 13.8 OS package/CVE records, all with no Debian fixed version. A clean `apt-get update` upgraded eight available base packages; those fixes did not resolve the remaining findings. The production frontend image has zero findings. Both production image scans pass the configured CI policy (`HIGH,CRITICAL`, `ignore-unfixed: true`); no valid finding was hidden. The Debian records remain for operator risk review and should be rescanned after Debian security updates.
- These local checks establish repository build/test readiness only. Production Cloudflare bindings, secrets, URLs, provider settings, and the target D1/R2 were intentionally not accessed or verified; the Worker has not been deployed.

### Local bug-fix verification (2026-12-15)

- Backend tests: 260 passed, 2 skipped. Cloudflare Worker tests: 96 passed, 7 subtests passed.
- Frontend tests: 58 passed; TypeScript and production build succeeded. Vite reports a 654 kB minified lazy chunk (168 kB gzip), above its 500 kB advisory threshold.
- Fake-service Playwright E2E: 3 passed. Frontend and E2E `npm audit` reported zero vulnerabilities; backend and Python 3.14 Cloudflare lockfile `pip-audit` reported no known vulnerabilities.
- Worker email signup/code verification and Worker Meta Graph request contracts are exercised with fake `workers.fetch` responses. These tests validate verification-message content, safe provider failures, Reel/single-image/carousel/publish request payloads, app-secret proof, and normalized Meta errors; they do not contact an email provider or Meta.
- Local Worker browser checks confirmed a landscape source saved as 1080×1920 MP4, an exact 9:16 cover saved as a separate image, and no browser runtime errors. A pending admin edit/back flow returned to the admin review route. Worker readiness/admin SPA returned 200; the OAuth error callback returned 303 with security headers. The redirect was not followed.
- No real Instagram post or email was sent. The local Worker remains available at `http://127.0.0.1:8787`; production provider settings and bindings remain unverified. Repository test/build readiness does not establish production readiness.

### UI contrast and static asset hardening (2026-12-16)

- Tailwind dark-mode utilities now follow the app's `data-theme` toggle. Contrast adjustments cover
  the schedule picker, Reel cover input, semantic feedback colors, tertiary dark-theme text, avatar
  labels, and form borders. The new `src/test/contrast.test.ts` checks theme tokens against the
  WCAG AA text and control-border ratios.
- Plus Jakarta Sans is bundled locally so the app does not request Google Fonts, which the Worker
  content security policy blocks. `frontend/public/_headers` applies the security headers and
  immutable caching to static Worker assets.
- This change was applied from the operator's downloaded contrast/deploy patch. Local Worker,
  browser, and test verification results are recorded after the current audit; do not infer that
  real Meta publishing or email delivery was verified.

### Contrast patch and local Worker UI audit (2026-12-16)

- Applied the downloaded `180dc-contrast-deploy-fixes.patch` changes, preserving pre-existing uncommitted work. Self-hosted only the Latin Jakarta Sans variable font after browser CSP checks showed the other bundled subsets were inlined as `data:` fonts and blocked by the Worker policy. Added regression coverage for the local font asset and contrast palette.
- Frontend: 74 tests passed across 20 files; production build succeeded. `npm audit` reported zero vulnerabilities after lockfile install. Build emits the existing large-chunk advisory.
- Cloudflare Worker: 96 tests passed, with 7 subtests. Frontend and Worker continue to use Wrangler local D1/R2 emulation for this audit. Readiness returned HTTP 200.
- Browser UI checks against the local Worker covered member/admin login and navigation; submission creation, image upload, crop, carousel add/reorder/remove, drafts, edit, submit, resubmit, approve, reject and terminal rejected state; invalid/empty media; caption length; notifications and read/unread filters; password validation/change/restore; whitelist add/remove and CSV valid/invalid/duplicate rows; admin creation and forced first-login password rotation; theme toggle; and no-account publishing guard. Signup form native email validation and its expected local 503 response with email provider absent were verified. No browser JavaScript errors were observed in the final theme, signup, and rejection checks.
- Review UI has no whole-submission delete action; the tested deletion behavior is removal of media from drafts/editable submissions. No code path was invented to expose deletion.
- The backend FastAPI suite was started but produced no test output for an extended period and was stopped; it is a separate app path and was not treated as the D1/R2 Worker result. The repository's FastAPI E2E configuration was not used for Worker verification.
- A temporary Quick Tunnel to `http://127.0.0.1:8787` is available at `https://receptors-addresses-hydrogen-blackberry.trycloudflare.com` and its public `/health/ready` returned HTTP 200. It is an ephemeral local test tunnel. Local Meta publishing credentials were deliberately not loaded, so Instagram OAuth/real publishing, real email delivery, and scheduler execution against Meta were not exercised. No production resources, remote D1/R2, account settings, or real Instagram/email services were accessed.
- `git diff --check` passed. All source and documentation changes remain uncommitted, including the pre-existing changes present before the patch was applied.
