---
title: "Instagram integration and publishing"
description: "Instagram integration and publishing"
---

# Instagram integration and publishing

The club deployment target is the Cloudflare Worker described in
[CLOUDFLARE.md](CLOUDFLARE.md). It connects Instagram professional accounts through Meta's Facebook
Login for Business (Instagram API with Unified Login), exchanges OAuth codes, encrypts access tokens
with AES-256-GCM and never sends them to the browser. The separate FastAPI deployment has equivalent
integration code and remains available for its PostgreSQL stack. Connections are shared between administrators;
each administrator has their own default account. The integration is optional: without credentials
the application runs and the integration endpoints report "not configured".

## Configuration

| Variable | Purpose |
| --- | --- |
| `META_APP_ID`, `META_APP_SECRET` | Meta application credentials |
| `META_CONFIG_ID` | Facebook Login for Business configuration ID |
| `META_TOKEN_ENCRYPTION_KEY` | 32-byte key, base64 or hex |
| `PUBLIC_BASE_URL` | Public HTTPS origin Meta can reach; required for publishing |
| `META_REDIRECT_URI` | Optional; defaults to `PUBLIC_BASE_URL` + `/api/v1/integrations/instagram/oauth/callback` |
| `CORS_ORIGINS` | The **first** entry is where the browser returns after Meta sign-in |
| `META_GRAPH_API_VERSION` | Default `v27.0` |
| `META_REQUIRED_PERMISSIONS` | Default `instagram_basic,instagram_content_publish` |
| `META_GRAPH_BASE_URL` | Leave at the default; only the E2E suite changes it |

For Worker deployment, set these as Worker variables/secrets in Cloudflare configuration. Set
`PUBLIC_BASE_URL` to the final public HTTPS Worker origin, and register
`<PUBLIC_BASE_URL>/api/v1/integrations/instagram/oauth/callback` in Meta. Local Worker tunnel testing
should use a local fake Graph endpoint and no real publishing credentials; see
[the local Worker workflow](CLOUDFLARE.md#local-worker-and-temporary-tunnel). The repository does
not include an email capture server; Worker email delivery is tested with fake `workers.fetch` calls.
Signup on a Worker without email-provider settings returns HTTP 503.

Generate the encryption key:

```bash
python -c "import base64,os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"
```

Keep the key stable and backed up. Changing it makes stored tokens unreadable.

## Meta setup

1. Create a Facebook Login for Business configuration using Instagram API with Unified Login.
2. Register the callback URL as a valid OAuth redirect URI, exactly.
3. Grant the permissions for business discovery and publishing; complete App Review where required.
4. In the portal, open **Instagram** and connect each Business Portfolio. The connecting person
   needs access to the portfolio and its professional accounts.

The portal stores the token Meta's login returns. If you need a Business Integration System User
token, set it up in Meta Business settings. No webhooks are used.

## Publishing

Only approved submissions can be published, immediately or at a future time.

| Format | Requirements |
| --- | --- |
| Single image | JPEG, at most 8 MB, aspect ratio 4:5 to 1.91:1 |
| Reel (single video) | Saved as H.264 MP4, 3 seconds to 15 minutes, at most the configured upload limit (90 MB by default) |
| Carousel | 2 or more items; images as above; videos 3–60 seconds (at most 10 items) |

Captions are limited to 2,200 characters. The default upload limits are lower for video (90 MB).

The editor offers **Auto detect**, **Single post**, **9:16 Reel**, and **Carousel post** choices.
On save, a single-video Reel is converted in the browser to a 1080×1920 MP4 with the full frame
preserved over black; carousel video retains its source aspect ratio. Source formats must be
decodable by the browser, and conversion requires H.264 encoding (plus AAC encoding when the source
audio is not AAC). Reels and Trial Reels therefore do not require users to pre-crop their source
video. Carousels accept 2–10 post media items. A dedicated cover image picker
is separate from post media and carousel order. Its image is stored with the submission, excluded
from format detection, and sent as the Reel cover for either regular or Trial Reels. A hosted HTTPS
cover URL remains available as an alternative.

Trial Reel is opt-in and sends Meta's `trial_params` for manual graduation. API/account availability
is controlled by Meta and has not been verified with a real publish. Meta errors use the existing
publishing job failure flow.

The Feed and Profile grid previews are draft approximations. Reel covers appear as the Reel feed
poster and profile tile; users can switch to the underlying video preview. Carousel navigation, a
9:16 Reel frame, and a pointer-driven 3D phone stage are included; reduced-motion preferences disable
the stage effect. Existing profile tiles are placeholders and the app does not fetch a live Instagram
profile.

### Member upload and crop workflow

When a PL1 member selects media, the browser inspects image dimensions with EXIF orientation applied.
Each image outside the supported 4:5–1.91:1 range is marked **Needs cropping** and kept local
until the member selects a crop ratio, repositions/zooms the image, previews it, and confirms. The
crop is encoded as JPEG within Instagram's 8 MB image limit. Carousel images are checked
individually; submission stays disabled until all media is valid and the member confirms the final
preview. Corrupt images and invalid video durations are shown before submission.

The Worker accepts normalized JPEG only and checks its markers and dimensions without decoding
pixels; PNG, WEBP, EXIF-oriented, and oversized images are normalized in the browser. The FastAPI
stack retains Pillow decode/re-encode validation. Do not add Pillow to the Worker until a compatible
patched runtime is verified.

Video cropping/transcoding is not supported. Videos are inspected by the Worker in the club deployment
and by the backend in the FastAPI deployment; single Reels must be MP4 and 3 seconds to 15 minutes,
while carousel videos must be MP4 and 3–60 seconds. Explicit 9:16 and Trial Reel selections check
video dimensions on both client and server. Auto detect remains available for other supported ratios.
The API checks server-side image dimensions and video metadata at submission, and repeats the checks
before approval/publishing; client metadata is ignored.

### Previous local verification record

The crop/upload regression coverage was run locally with disposable test data and a fake Meta Graph
API. Results: backend `263 passed, 2 skipped`; frontend `45 passed`; Cloudflare Worker `15 passed,
3 subtests passed`; Playwright browser E2E `3 passed`; TypeScript check and production frontend build
passed. Backend pytest reported five existing deprecation warnings. Commands:

```sh
cd backend && .venv/bin/python -m pytest -q
cd frontend && npm test -- --run && npm run build
cd cloudflare && .venv/bin/python -m pytest -q tests && .venv/bin/python -m compileall -q src
cd .. && E2E_PYTHON=backend/.venv/bin/python npm test --prefix e2e
```

The browser E2E suite uses a local fake Graph API; these tests did not deploy anything or publish to
Instagram.

### Jobs

The request returns a `PENDING` or `SCHEDULED` job; publishing runs in the background and the UI
polls it. Each job records its destination account. A submission gets one job.

| Status | Meaning |
| --- | --- |
| `PENDING`, `SCHEDULED` | Waiting to run |
| `RUNNING` | Held by a worker under a lease |
| `SUCCEEDED` | Meta confirmed the post |
| `FAILED` | Stopped with a known error |
| `CANCELLED` | Cancelled by an administrator |
| `NEEDS_ATTENTION` | Outcome unknown; check Instagram and resolve ([RUNBOOK.md](RUNBOOK.md)) |

Transient errors are retried automatically, up to `PUBLISHING_MAX_ATTEMPTS`. Invalid-token and
permission failures can be retried after the connection is healthy again. Other permanent failures
cannot.

## Scheduler and recovery

The scheduler ticks every `PUBLISHING_SCHEDULER_INTERVAL_SECONDS`. It recovers jobs whose lease
expired, runs due jobs, runs opt-in retention and maintains tokens. `publish_requested_at` is saved
before the publish call, so recovery asks Meta about the container before sending anything again.
With `PUBLISHING_SCHEDULER_ENABLED=false`, immediate publishing still runs, but scheduled jobs,
automatic retries, recovery, scheduled purges and token maintenance do not.

## Token lifecycle

Tokens are classified using Meta's `debug_token`. Non-expiring system-user tokens are only
validated. Expiring system-user tokens are refreshed within `META_TOKEN_REFRESH_WINDOW_DAYS` of
expiry. User tokens cannot be refreshed; administrators are notified to reconnect. A failed
refresh keeps the old token.
### Admin review edits and image crops

PL2 administrators can open a pending submission in the submission editor from its review page. Saving writes an audit event and leaves the submission pending; the administrator must subsequently approve, reject, or request changes. Pending media uploads use the same server inspected upload validation as member submissions. Media removal, replacement, and order changes are available only through authenticated submission endpoints and are rejected after publishing begins.

Each image crop is rendered and confirmed as its own image file before upload. The crop editor starts with the complete image fitted in view; users can move and resize the crop outline, choose an Instagram supported ratio, and opt into zoom. Carousel order changes do not carry crop settings between images because each crop is committed to that image's bytes independently. Instagram carousel item count, image ratio and size, and video format and duration are enforced by the backend before review approval.
