---
title: "Newsletter audit, modular email boundary, and CI/CD"
description: "Newsletter audit, modular email boundary, and CI/CD"
---

# Newsletter audit, modular email boundary, and CI/CD

> **Provider update:** This audit also records the earlier Nightmail implementation. The
> current mail transport is Spacemail SMTP (`apps/admin-api/lib/spacemail.ts`); the
> deployment workflow requires `SPACEMAIL_SMTP_USER` and `SPACEMAIL_SMTP_PASS`.
> Historical Nightmail findings below describe the previous provider only.

Date: 2026-12-12. Base: `main@5b57dc620c9890735911dd4f554ce0100e5b7703`.
Branch: `lane/180dc-website`.

Scope: newsletter system end to end (post → render → send → unsubscribe) and CI/CD, on the
repository's current hosting (Pages frontend + `admin-api` Worker). Hosting/DNS migration is
another owner's item; `wrangler.single-worker.toml` is a proposal only. The repository's own
docs claimed the newsletter endpoints were already fixed; that claim was not trusted. Every
hop was traced in the code and re-run against local `wrangler dev`, local D1, and a mock
Nightmail server.

## Findings and fixes

| # | Severity | Finding (before) | Exploit / failure | Fix (after) | Evidence |
|---|---|---|---|---|---|
| 1 | Critical | `GET /api/newsletter/unsubscribe?email=` was public, unauthenticated, unrate-limited, email-only. | Anyone knowing a subscriber's address could unsubscribe them with an image tag or shared link; no token, no consent. | The route 302s to the unsubscribe request page. The page POSTs `/api/newsletter/unsubscribe/request`; the API mails a 48-hex token link. Email-only unsubscribe is gone. | e2e: legacy GET 302; request 200; token POST unsubscribes. |
| 2 | High | OTP used `Math.random()`. | Predictable editor login codes. | `crypto.getRandomValues()` with six-digit padding. | Code + unit review. |
| 3 | High | In-memory `Map` rate limits per isolate; the D1 limiter existed but was unused. | Rotating IPs/isolates bypassed signup/send/OTP limits. | Public write routes use `checkRateLimitD1` per IP and a per-email key; 429 carries `Retry-After`. | e2e: per-email and per-IP 429 with header. |
| 4 | High | Editor draft update/send accepted any post id. | Any editor could overwrite or send another editor's post. | Update/send require `created_by = session email` (or the `editorial-sync` seed row). | e2e: editor B gets 403. |
| 5 | High | `testEmail` accepted any address; the UI hardcoded a personal address. | An authenticated editor could use the org domain as an open relay. | Test sends only to the session email; the hardcoded address is removed; UI says "Send test to me". | e2e: other address 403; self 200. |
| 6 | High | `GET /api/newsletter/:id` returned drafts. | Unpublished content readable by id/slug. | Public detail requires `sent_at IS NOT NULL`; drafts are only in the authenticated editor list. | e2e: draft 404, sent 200. |
| 7 | Medium | Re-subscribe reused the old unsubscribe token. | A leaked old link could unsubscribe the address after a re-subscribe. | Every re-subscribe rotates the token; old token → `not_found`; replay of the current token → `already`. | e2e: rotation + old/new token behavior. |
| 8 | Medium | Admin `POST /api/newsletter` stored raw HTML and arbitrary `imageUrl`; event mail interpolated it into `<img src>`. | Stored HTML/attribute injection; unsafe schemes. | Admin saves sanitize content and validate image URLs (HTTPS or same-origin path); event mail uses the validated URL. | Renderer unit tests + typecheck. |
| 9 | Medium | Subscribe did `SELECT` then `INSERT`; case variants duplicated; concurrent duplicates could 500. | Duplicate rows/welcome mail; inconsistent counts. | Emails lowercased, length/control/ASCII validated; inactive rows reactivate atomically; new inserts use `ON CONFLICT DO NOTHING`; migration lowercases and adds a unique `lower(email)` index. | e2e: mixed-case duplicate idempotent. |
| 10 | Medium | OTP verify checked `used=0` then updated. | Concurrent replay could mint two sessions. | Conditional `UPDATE ... WHERE used=0`; only the request that changes one row creates a session. | e2e: second verify 400. |
| 11 | Medium | Existing editor sessions were not rechecked against authorization. | Removed editors/demoted members kept a 24h send session. | `verifyNewsletterSession` re-runs authorization on every protected request and deletes the session on failure. | e2e: removed external editor 401. |
| 12 | Medium | No post-level send idempotency. | Duplicate blasts. | Send rejects `sent_at` (409) and pending/processing campaigns for the same post (409); one real send per post per hour. Test campaigns are ignored by the duplicate check. | e2e: second send 409. |
| 13 | Medium | CORS/CSRF allowed any localhost origin in production. | Local-host origin bypass. | Dev origins only outside production; explicit current allow-list; every mutating API request requires an allow-listed Origin; one-click unsubscribe is token-exempt. | unit CORS tests; e2e evil origin 403/no ACAO. |
| 14 | Low | Subscriber count had no rate limit. | Trivial scraping. | D1 per-IP limit (60/min). | e2e/code. |
| 15 | Low | Resend/Spacemail was the mail layer. | Two provider paths and stale secrets. | One provider: Nightmail `POST /v1/emails/send` with bearer auth and idempotency key; marketing/transactional category is mapped by the adapter. No key logging. | `nightmail.test.ts`. |
| 16 | Low | Newsletter editor uploaded PDF/DOCX/images to R2 and send attached them. | R2 forbidden for this lane; Gmail/provider size risk. | Upload routes removed; post images must be external URLs; event mail rejects `sourceFileUrl` (400); the send path no longer reads R2. | e2e: upload 404, event attachment 400. |
| 17 | Low | Newsletter email was one bespoke string with an email-only unsubscribe link and no size guard. | Gmail clipping; token bypass; site/mail drift. | `lib/newsletter-email.ts` renders the same post as table-based inline email with "View in browser", a token placeholder, and a teaser fallback under 100 KB (Gmail clips at 102,400). | `newsletter-email.test.ts`: 3 tests. |
| 18 | Info | Admin/send auth was custom D1 token auth. | Owner decision: keep it. | No auth rewrite. Routes stay server-side token-checked and grouped for a future Access policy. | e2e: unauthenticated 401, wrong power 403. |
| 19 | Info | No provider boundary; routes called Nightmail-specific functions and concepts. | Swapping providers would touch routes and the queue. | `MailTransport` (`isConfigured`, `send`) and `SubscriberStore` (`findByEmail`, `ensureToken`, `subscribe`, `unsubscribeByToken`, `listActive`, `listAll`, `countActive`) are the only boundaries. Nightmail is one adapter; routes, queue and frontend see only the interfaces. | `mail-transport.ts`, `subscribers.ts`, `nightmail.ts`; unit tests; PR line comments. |
| 20 | Info | No CI, no automated tests. | Regressions uncaught. | PR CI: install/build/typecheck/unit tests/dry-runs (current Worker + proposal). Main deploy: secrets preflight, Worker secret check, `admin-api` deploy, current Pages deploy. Vitest covers renderer, Nightmail and CORS. | Workflow files; local runs. |
| 21 | Info | Hosting migration was attempted in the first pass. | Out of scope; another owner owns the members host/DNS. | Reverted the Pages removal, asset host config and members redirect. Current Pages + admin-api path restored. `wrangler.single-worker.toml` is a proposal with no domains/routes; cutover steps are documented for the hosting owner. | `git diff`; deployment doc. |
| 22 | Low | Members login logged the first 8 characters of the session token. | Partial credential in browser console or shared-screen capture. | The login debug log keeps only email/power; no token material is logged. | source scan; built bundle scan. |

## Modular boundary (PR review notes)

- `MailTransport` is intentionally one method pair: `isConfigured()` and `send()`. It hides
  retries, provider auth, idempotency headers, marketing-vs-transactional mapping and
  attachment upload. A second provider implements those four decisions in one adapter.
- `category` is the only mail concept routes know: `"marketing"` (bulk post/event) or
  `"transactional"` (OTP/welcome/letters). Nightmail maps marketing to `kind: "marketing"`
  plus the configured topic, and transactional to `kind: "transactional"` plus
  `unsubscribe.url`. This is provider-specific and stays in `lib/nightmail.ts`.
- `SubscriberStore` owns the D1 subscriber decisions: normalization, atomic upsert,
  token creation/rotation, active/inactive transitions, and provider consent sync. It
  returns domain results (`created`/`reactivated`/`already`, `unsubscribed`/`already`/
  `not_found`) so routes do not see SQL or provider errors.
- `confirm` is deliberately absent. The current product is single opt-in with a welcome
  email; adding a pending state and confirmation token would change the product, not just
  the code. The interface is small enough to add `confirm` when double opt-in is adopted.
- The old Spacemail/Resend adapter was removed, not kept: it depended on SMTP secrets and
  the owner chose Nightmail; keeping it working would require real credentials and tests.
- Not generalised: templates, queue pacing, D1 schema, rate limiting and the post renderer
  stay where they are. Only the provider call and subscriber store moved behind interfaces.

## Local verification (request-level)

`bash apps/admin-api/tests/run-newsletter-e2e.sh` starts a mock Nightmail provider, local
D1, and `wrangler dev`. Decisive observables:

- `POST /api/newsletter/subscribe` new → 200, one lowercased row, one welcome with `/unsubscribe/<48-hex>`.
- Duplicate/mixed-case → 200 idempotent, no second row/welcome.
- Invalid/control/unicode/overlong → 400.
- `POST /api/newsletter/unsubscribe/request` → 200; mail contains a token; token POST →
  `unsubscribed`; local row inactive; mock provider got `POST /v1/contacts/{id}/consent`
  with `status: "unsubscribed"`; replay → `already`.
- Re-subscribe → new token; old token `not_found`; new token `unsubscribed`.
- Legacy `GET /api/newsletter/unsubscribe?email=` → 302.
- Draft detail → 404; after send → 200 with sanitized content.
- Board send no token → 401; member → 403; board → 200; second → 409.
- Editor B update/send A's post → 403; test to another address → 403; test to self → 200,
  then cron delivers and the post stays unpublished.
- OTP → six digits, session works, replay 400; removed external editor's session → 401.
- Upload route → 404; event `sourceFileUrl` → 400.
- Per-email and per-IP signup limits → 429 with `Retry-After`.
- Evil origin mutation → 403 and no ACAO; allowed origin gets ACAO.
- Real sends → queued, cron delivers marketing mail with "View in browser", post URL and no
  `<script>`.
- Built frontend bundle scanned → no `NIGHTMAIL_API_KEY`, `CLERK_SECRET_KEY` or test-key
  markers; no tracked `.env`/`.dev.vars`; login log no longer includes token material.

Result: **19/19 checks passed** in the final local run.

## Could not verify locally

- Real Nightmail delivery, domain verification and provider consent updates (no production
  key/DNS).
- The hosted cron against production D1.
- The current Pages deployment and the proposed single-Worker cutover.
- Cloudflare Access in front of admin/send routes (owner decision; routes are grouped and
  keep their own token checks).
- Actual Gmail clipping (the renderer enforces 100 KB; the teaser path is unit-tested).

## Owner/operator steps

- **Nightmail:** verify the sending domain, create a Send key, set
  `NIGHTMAIL_API_KEY` as a Worker secret and GitHub secret, optionally create the topic and
  set `NIGHTMAIL_TOPIC_ID`.
- **CI/CD:** set `CLOUDFLARE_API_TOKEN` (Workers + Pages edit), `CLOUDFLARE_ACCOUNT_ID`,
  `NIGHTMAIL_API_KEY`, `CLERK_SECRET_KEY` in GitHub Actions. Set the two Worker secrets on
  `admin-api`. The deploy workflow fails loudly if any is missing.
- **Single-Worker cutover:** a separate owner's step. `wrangler.single-worker.toml` has no
  domains/routes and is not used by CI. See `docs/operations/deployment.md` for the exact
  cutover checklist (hostnames, Pages deletion, assets build, `/members` redirect, deploy
  switch).

## Residual risks and follow-ups

- **Legacy R2.** The Worker still binds R2 for non-newsletter features (case studies, club
  files, gallery, Letter Studio). The newsletter path no longer uses R2; removing the rest
  is a separate migration.
- **Provider suppression.** Unsubscribe writes Nightmail marketing consent; bounce/complaint
  suppression is provider-managed and not lifted by re-subscribing. Nightmail's OpenAPI
  exposes consent, not a raw suppression write.
- **Provider webhook.** Nightmail's own unsubscribe footer updates the provider but not our
  store. Our token link updates both. A signed email-event webhook can close that gap later.
- **List bombing.** Subscribe remains public because the Clerk page and the separate
  newsletter site use it. Per-IP/per-email limits and the idempotent upsert bound abuse; a
  server-verified Clerk token or double opt-in is a product decision.
- **Hosting.** This branch does not change DNS, the members host, or the Pages project.
