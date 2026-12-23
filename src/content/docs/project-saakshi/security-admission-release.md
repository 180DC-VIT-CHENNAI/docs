---
title: "Security and mobile navigation release"
description: "Security and mobile navigation release"
---

# Security and mobile navigation release

## Behavior changes

Public payment confirmations now have bounded application quotas: 20 attempts per client/minute, five per payment/minute, and 120 overall/minute, returning 429 with Retry-After before further provider work. Identical in-flight payment/order verification is shared; results are not cached, and expected-order constraints remain separate. Provider requests time out after 15 seconds. Signed webhooks and scheduled reconciliation remain independent of the public confirmation quota.

Webhook handling returns 503 when its signing secret is absent and 401 for invalid signatures. Valid signed events retain provider verification and idempotent settlement. The target Worker's secret-name metadata confirms RAZORPAY_WEBHOOK_SECRET exists; its value was not inspected or changed.

The existing phone evidence flow still receives `upload_url` and makes the same raw PUT. New URLs are 15-minute, object/type-bound upload grants, using a separate JWT issuer/audience from sign-in. The server checks the grant and content type before parsing bytes, rejects declared and streamed bodies over 20 MiB before storage writes, accepts a full 20 MiB object, bounds upload concurrency, and limits repeated grant/client use. Storage writes time out; unfinished requests cannot outlive their grant. Existing post-upload size and immutable-review-copy checks remain. Previously issued direct storage URLs naturally expire; they cannot be revoked by this code change.

The pending mobile navigation changes replace the off-screen menu with a contained drawer while retaining desktop navigation. Shared dialog focus now captures the tapped invoker before layout effects, including WebKit nested-dialog cases. Background scroll position is preserved.

The release also includes the already tested identity/session invalidation, private donor-programme isolation, and duplicate donation-allocation fixes described in `hq-mobile-menu-and-security-followup.md`. No schema changes or historical data repair are included.

## Verification

- Backend: 31 unit tests and all 19 flow suites passed on fresh local SQLite and loopback-only providers. New admission tests cover throttling, deduplication, valid/invalid/missing webhook authentication, exact-size uploads, MIME/expiry/forged token checks, and declared/streamed oversize rejection with no rejected storage writes.
- Local Cloudflare workerd test: no database bindings; normal and full-20-MiB uploads returned 200, larger declared and chunked uploads returned 413, and only accepted uploads reached mock storage.
- HQ typecheck, seven unit tests, production build, routing/layout/handoff checks, and 63 responsive checks each in Chromium and WebKit passed. Remote CI results are recorded in the PR after completion.
- Worker dry-run bundle passed. Only the saakshi Worker in account 2d8e86c5870a28947cb3eea1e20a8d86 is authorized for deployment.
- Existing APK SHA-256 before release: E5C59ED1D44482E352274D9FBF1FE35F98BDBA89026CD16A16C6C6D7864370AD. No native source or APK build is changed.

## Ship-gate triage

The generic scanner ran on credential-free server/HQ source snapshots. Its raw heuristic result is not a passing release verdict. Critical matches were reviewed against source and dynamic evidence:

- CSRF: protected mobile mutations require explicit bearer credentials; cookie-authenticated HQ writes run through sameOrigin and SameSite cookies. Hostile-origin and cookie revocation probes passed. Public code redemption requires a random, one-use, verifier-bound code; webhook and upload admission have separate signatures.
- Password hashing: SHA-256 matches hash high-entropy session tokens and file content, not user passwords. Clerk manages passwords. The HQ password-field match is not a local password database implementation.
- SQL templates: USER_COLS and scope fragments are developer-controlled constants; merge table/column identifiers come from the local schema, and copied columns use a fixed allowlist. User values remain bound parameters. Tenant and SQL-shaped-input tests passed.
- React `key=` matches are component identity keys, not provider secrets.
- Snapshot-only missing lockfile/favicon/robots/404 matches do not describe the whole repository: real lockfiles, assets and 404 routes exist. The runtime-specific Worker and browser tests are the relevant release evidence.

Residual hardening limits remain: full-site CSP rollout, a general React error boundary, broader authentication-abuse limits, centralized structured logging/alerting, and infrastructure policy verification are not certified by this release. Confirmation/upload quotas are in-memory supplementary controls and reset on isolate replacement; they do not replace edge controls. The generic scanner cannot infer the custom limit implementation or this multi-app Worker architecture. No production penetration/load testing was performed.

## Release and rollback

The deployment configuration pins Worker `saakshi` and the Technical.vitc account. There are no D1 commands, new storage bindings, SQL migrations, secret changes, APK builds or operations on other Workers. Application tests use disposable local storage only.

Before this release, the active saakshi version was `47517c5a-ce8b-4ba9-ae1b-605b558a9fc6`. If a release smoke check fails, rollback only that Worker using its pinned config and this version. Keep existing production secrets and storage intact. Commit, CI, final deployment and post-deploy smoke identifiers are recorded in the PR.
