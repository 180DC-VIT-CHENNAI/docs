---
title: "Security audit context"
description: "Security audit context"
---

# Security audit context

Trail of Bits `audit-context-building` orientation for the routing/mobile/security working tree based on commit `78e2c3cc5ec5758eaa6525a1c097824573f2bb3d`. This is a focused source dossier, not a vulnerability verdict or a complete audit. References describe the working tree as inspected on 2026-11-11; subsequent edits can move lines. No production credentials, account settings, live database writes, or APK artifacts were inspected or changed for this dossier.

## System and trust boundaries

The public Worker routes static pages and forwards API requests to the single named `saakshi` Database Durable Object. The object installs its SQLite storage driver before migration and Express dispatch (`apps/download/worker.js:13-35,54`). Its cron also runs evidence processing, push delivery and mail delivery (`apps/download/worker.js:42-49`). Server modules therefore share database state between browser/native requests and background processing.

External callers are anonymous visitors, pending Clerk accounts, donors, volunteers, field managers, organisation admins and platform superadmins. Identity comes from Clerk or an application session; roles and organisation membership come from local database rows, not browser role fields (`server/src/auth.js:36-68,174-185`). Outside systems are Clerk, Razorpay, R2/S3, the mail provider, Telegram, Firebase and the evidence-processing model. Their production control panels are outside this source-only context pass.

The common Express layer applies `nosniff`, framing denial, referrer policy and `no-store`, preserves raw JSON bytes for signatures, and bounds normal JSON to 100 KB with explicit larger upload/import routes (`server/src/api.js:20-34`). HQ installs `sameOrigin` before its auth router and routes (`server/src/hq/routes.js:23-26`). Other API families use bearer authentication or public flow-specific checks.

## Function records: identity

### `identify`, `fromAppToken`, `fromClerkToken` — `server/src/auth.js:38-69,165-170`

**Purpose:** Resolve the current local account from bearer identity.

**Inputs and assumptions:** Authorization text and request host are untrusted request inputs. JWT signing material and Clerk configuration are trusted runtime inputs. Clerk verification is external-source-available package behavior; the remote user's current verified email is an external API result.

**Blocks and effects:** `identify` tries the application token first, then Clerk. The application path pins HS256 and issuer, checks expiry through `jsonwebtoken`, and atomically updates only an unrevoked session; it then loads the session's user and excludes superadmins (`38-50`). The Clerk path supplies configured/local/request-host authorized parties to Clerk verification, finds the local Clerk ID, and additionally rechecks a superadmin's verified primary email (`55-68`). Unknown Clerk IDs go through `register`.

**Dependencies and coupling:** All callers must still reject inactive accounts and enforce their permitted role. `auth`, HQ `hq`, and donor guards do so independently (`auth.js:174-185`; `hq/auth.js:36-45`; `donor/routes.js:107-112,249-254`). Session revocation depends on database state, rather than waiting for JWT expiry.

**Open questions:** Deployment host/origin restrictions and Clerk key configuration are not established by this code pass. The code dynamically accepts the incoming HTTPS host as an authorized party; which hosts can reach this Worker is a deployment boundary to inspect separately.

### `register`, `verifiedEmail` — `server/src/auth.js:73-106`

**Purpose:** Bind a new Clerk identity to an existing verified email record or create a pending account.

**Inputs and assumptions:** Clerk ID is a verified token subject. Primary email must have Clerk verification status `verified` (`103-105`). Stored local email identity is treated as authoritative for relinking (`83-89`). Continuous synchronization when a different Clerk account changes its email: **nothing found** in this inspected path; the source comment at line 86 explicitly records this assumption.

**Blocks and effects:** Clerk lookup errors are translated; a matching verified email updates the existing local account's Clerk ID and audits relinking. Otherwise an insert creates only `pending`, with a Clerk-ID conflict retry and signup audit (`75-100`). No requested role or organisation is consumed from the caller.

**Dependencies and coupling:** Organisation approval and administrator-created users populate the local email/role records later consumed by this linkage. Pending accounts receive identity access through `auth()` but fail role-restricted guards.

**Open questions:** How Clerk email changes and recycled email identities are governed operationally; which surrounding account-management flows update stored addresses.

### `createAppCode`, `redeemAppCode`, `appSession` — `server/src/auth.js:196-234`

**Purpose:** Transfer a browser Clerk login into a native application session.

**Inputs and assumptions:** The authenticated code-creation route accepts a bounded challenge (`api.js:91-95`); redemption accepts a bounded code and verifier (`api.js:99-102`). The challenge is a plain verifier, as documented at `auth.js:194-195`; native delivery confidentiality is a client/platform assumption outside the server function.

**Blocks and effects:** Codes use 24 random bytes, store only their SHA-256 digest, and expire after five minutes. Redemption consumes only an unused, unexpired, matching challenge in one `UPDATE ... RETURNING`. It reloads the user and rejects inactive, pending and non-mobile roles before inserting a revocable session and signing HS256 with issuer, subject and configured/default lifetime (`196-233`). Code consumption precedes session creation; a downstream error leaves the code consumed.

**Dependencies and coupling:** Current roles are read again on subsequent API requests. `revokeSessions` sets `revoked_at` (`236-237`); user role/deactivation updates revoke app sessions and delete HQ sessions inside their transaction (`dashboard.js:297-300`). No APK implementation was changed or validated here.

## Function records: HQ access

### `caller`, `hq`, `sameOrigin` — `server/src/hq/auth.js:14-60`

**Purpose:** Authenticate HQ requests, constrain roles and check browser write origins.

**Blocks and effects:** An explicit Authorization header takes precedence over cookies. Cookie tokens are SHA-256 matched against nonexpired HQ sessions, then the current user is loaded; cookies cannot authenticate superadmins (`20-31`). `hq()` defaults to organisation admin, rejects inactive/missing users, rejects disallowed roles, and requires organisation membership for non-platform accounts (`36-45`). `sameOrigin` permits reads and absent-Origin requests; otherwise it compares origin host to request host, with a local-development exception (`54-60`).

**Dependencies and assumptions:** Cookie creation uses 32 random bytes, a seven-day expiry, HttpOnly, SameSite=Lax, Path=/hq and Secure except localhost; only the hash is stored (`16-17,75-85`). The platform sign-in response does not mint an HQ cookie (`74`). Protection of absent-Origin cookie-authenticated writes also depends on browser SameSite behavior and HTTP method/body handling; a requirement for an Origin header on every write is **nothing found** because native clients can omit it. Field managers are intentionally denied HQ despite older comments mentioning them (`hq/auth.js:12,34-44`).

**Open questions:** Deployment-level host/scheme policy, external CORS/cookie policy and browser compatibility must be verified separately. This record does not establish that host-only matching is equivalent to full origin matching.

## Function records: evidence lifecycle

### `ownSubmission`, presign, completion, finalization — `server/src/api.js:37-44,192-213,257-315`

**Purpose:** Let an assigned volunteer upload a report, then expose stable submitted evidence for later processing/review.

**Inputs and checks:** Submission/evidence IDs, UUIDs, kind, MIME, location and timestamps are untrusted. Routes require active volunteer membership through `auth('volunteer')`. `ownSubmission` joins submission, camp and local organisation. Presign accepts only enumerated MIME extensions and requires a photo-allowed consent for photo kind (`257-276`). It checks uploading status both before and inside its insert transaction (`267-282`). UUID retries must match the same submission, preventing a foreign UUID from returning its row (`285-290`).

**Effects and order:** Presign signs a staging path for 15 minutes, never a sealed destination. Completion joins owner and organisation, performs an external object existence check, then conditionally marks uploaded only if the report is still uploading (`296-313`). Finalization copies uploaded evidence first, then a transaction reloads state, verifies every currently uploaded source has a prepared copy, swaps object references, sets processing/recipient count and audits together (`192-209`). Repeated finalization of a non-uploading report returns success without recopying. A failed copy occurs before status/reference changes.

**Cross-function dependencies:** `prepareSealedEvidence` loads uploaded rows, copies to random server-only `sealed/` destinations and returns an ID/source/destination map (`evidence.js:9-21`). `storage.copyObject` sends S3 CopyObject; this depends on provider copy semantics, configured same-bucket permissions and availability (`storage.js:58-60`). `exists` retries only 403/404 and propagates other provider errors (`storage.js:30-41`). Transaction serialization is provided by `db.tx` and its query wait gate (`db.js:171-207`). Reads for HQ and dashboard join the requesting organisation/camp scope before generating a short-lived GET or reading bytes (`hq/routes.js:600-606`; `dashboard.js:668-679`).

**Assumptions marked nothing found:** A content-byte MIME signature/size check in this presigned upload path is **nothing found**; the signing function binds declared Content-Type (`storage.js:18-21`) and completion checks existence. A transactional recheck of report state inside the consent insertion transaction is **nothing found** in `api.js:237-253`; the state is checked immediately before opening that transaction. The relationship between that ordering and concurrent finalization remains an open question, not a finding in this phase.

**Open questions:** Actual R2 CopyObject permission/behavior and metadata preservation are external dependencies; source analysis cannot establish them. Cleanup of unused copied/staging objects is outside the inspected lifecycle. Review concurrency with consent creation and concurrent presign/completion while copying.

## Function records: payment

### Order creation, confirmation, webhook, `settle` — `server/src/donate.js:19-31,66-175`

**Purpose:** Record captured provider payments exactly once against the server-selected donor/programme.

**Inputs and checks:** Order creation resolves identity, requires active pending/donor, validates amount and eligible camp, and writes user/camp/programme/organisation into provider order notes (`66-83`). Browser payment IDs are bounded; optional order/signature must appear together and match HMAC-SHA256 in constant time (`88-110`). The webhook checks its raw-body HMAC only when the webhook secret is configured (`113-119`); mandatory presence of that secret is **nothing found** in this route.

**Blocks and effects:** Both confirmation and webhook call `settle`, which fetches payment and order from Razorpay using configured server credentials, rejects noncaptured/non-INR/orderless payments and mismatched expected order, and uses provider notes rather than request donor/amount metadata (`134-139`). The serialized transaction returns an already-recorded payment immediately; otherwise it loads the noted user, promotes only pending to donor, creates the donor record, selects the provider-noted programme, records money, attaches the unique payment reference/camp, and queues receipt atomically (`140-174`). Already paid money stays assigned to its originally noted programme even if its publication status changes. The webhook acknowledges definitive client errors but propagates provider/database failures for retry (`123-128`).

**Dependencies and coupling:** `rzp` fails 503 without provider credentials and otherwise calls the configured/default HTTPS provider base (`19-31`). `money.recordDonation` validates donor/programme against a supplied organisation when called by admins; online settlement intentionally uses provider-noted programme ownership (`donor/money.js:90-119`). Its writes link the donor to the receiving organisation, update totals and notify. Receipt enqueue is inside the same transaction (`donate.js:190-200`).

**Open questions:** Trust and access controls over runtime API-base configuration, Razorpay account/order notes and webhook settings are external. This pass does not confirm a webhook signature being optional can alter financial records without passing independent provider checks; that question belongs to the subsequent hunting phase.

## Cross-organisation access rules

`campScope` always binds organisation and, for field managers, manager ID (`dashboard.js:29-31`). `manageable` restricts staff to their organisation, with explicit legacy Saakshi pending-user and linked-donor branches (`dashboard.js:237-244`). Donor login email cannot be reassigned by an organisation admin; accounts linked to other organisations cannot have shared role/name/active state changed by one organisation (`dashboard.js:269-286`). Camp columns intentionally exclude organisation ID, and update predicates repeat ownership (`dashboard.js:467-470,479-500`). Assignee validation checks active role and organisation (`dashboard.js:400-413`).

Donor endpoints derive donor ID from the authenticated user (`donor/routes.js:107-112`). NGO endpoints require admin plus enabled organisation donor features; organisation IDs come from `req.user.organisation_id`, not client payload (`donor/routes.js:249-274`). Shared donor money helpers deliberately interpret `orgId === undefined` as internal/global mode (`donor/util.js:28-31`; `donor/money.js:59-68,90-104`), so caller provenance is part of the contract and must remain in the hunting/review scope.

## Coverage and remaining context questions

This pass followed identity lookup, registration, code redemption, role guards, HQ cookie reads/writes, volunteer upload/finalize, provider settlement and their direct database/storage/money helpers. It did not inspect every UI component, every donor allocation/AI function, every cron processor or the production provider settings. It did not execute vulnerability tests or assign severity.

Priority questions for the next phase are stored-email relinking continuity; absent-Origin browser writes; consent/finalize concurrency; declared MIME versus actual upload bytes; provider webhook-secret configuration; and all callers of money helpers that intentionally allow omitted organisation scope. A global request throttling guarantee for these authentication/payment routes is **nothing found** in the inspected common Express middleware; Cloudflare-level rules were not inspected.
