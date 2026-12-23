---
title: "Saakshi local penetration test — 12 November 2026"
description: "Saakshi local penetration test — 12 November 2026"
---

# Saakshi local penetration test — 12 November 2026

## Result and scope

Executed the security-pen-testing skill's local API testing methodology. Three previously observed concerns were reproduced: payment-confirmation request amplification, an upload grant without a signed size restriction, and conditional webhook signature enforcement. No new authentication bypass, cross-tenant data disclosure, or ledger manipulation was demonstrated in the selected current-code tests. This is a limited local assessment, not a security certification or a completed production pentest.

Tested the current working tree on `saakshi-mobile-menu-security`, based on `cbc114af2874ef7aca805c309b1d4697dd991f68`. It includes existing uncommitted security fixes; passing results must not be interpreted as proof that production contains those fixes. Shannon was not used for these results.

Every database was a new disposable local SQLite file. Test identities, payment records, storage credentials and signing keys were synthetic. A process preload cleared provider-related environment variables and blocked non-loopback fetches and socket connections. Clerk JWKS responses in the session suite were mocked before network access. No environment files or credential stores were inspected. The npm advisory checks contacted only the package registry.

No production traffic, D1 queries, Cloudflare operations, live bucket/payment/email operations, APK changes, application fixes, deployment, push, PR or merge were performed in this assessment.

## Executed checks

| Suite | Actual result |
| --- | --- |
| Role, tenant, input, mass-assignment and session boundaries | 185 HTTP checks passed |
| Identity/session replacement, code replay, expiry, revoked credentials, real JWT signature verification with ephemeral local JWKS, and transaction rollback | 107 HTTP requests; 15 scenarios passed |
| Foreign ledger/storage writes, donor privacy, duplicate allocation IDs, concurrent/replayed allocation, scoped exports/notifications, payment target tampering and signed webhook replay | 6 adversarial scenarios passed |
| Expanded HTTP probes | 29 HTTP requests; 6 groups passed |
| Backend unit suite | 30 passed |
| npm advisories | Zero reported in server, HQ, admin, download, legacy frontend and NGO HQ prototype dependency trees |
| Targeted secret-literal scan | 98 selected tracked source files; no matching private-key, AWS-key, live secret-key or GitHub-token literals |

The first unit-suite attempt had four sandbox loopback-access failures. The same suite then passed all 30 tests with loopback access permitted and the outbound-network guard retained. These were environment failures, not reported application vulnerabilities.

The expanded probes verified:

- Secret-file/database/debug forced browsing returned 404 in the Express application.
- HTTP method changes did not bypass staff authentication.
- Malformed JSON and invalid schemas returned 400; oversized ordinary JSON returned 413, without server stack disclosure in tested responses.
- An unapproved NGO account received `under_review`, could not enter HQ, and could not select another applicant's email to disclose that applicant's status.
- Production-host-shaped HQ cookies carried HttpOnly, Secure, SameSite=Lax and Path=/hq. Hostile, null and deceptive origins were refused, including a forwarded-host spoof. Logout revoked the cookie.
- An unsigned JWT containing a real synthetic session identifier was refused.

## Findings

Severity is qualitative and provisional. No CVSS score is assigned without deployment-specific exploitability evidence.

### PT-01 — Public payment confirmation amplifies provider requests

**Provisional severity: medium. Verified locally; edge protection not assessed.**

Location: `server/src/donate.js:100`, `POST /donate/confirm`.

Fifteen sequential unauthenticated confirmation requests carrying a syntactically valid synthetic payment ID caused 30 reads against the mock payment provider. All returned 400 and none returned 429. No bulk traffic or load test was performed. The handler accepts a payment ID without requiring the optional checkout signature, then performs provider verification.

This demonstrates provider work before application-level rejection in the tested request sequence. It does not establish that production is unprotected by Cloudflare rules, nor prove an unlimited attack rate. Potential impact is provider quota exhaustion or avoidable processing cost, not fabricated donations.

Recommended action: apply per-client and per-payment limits before provider calls; deduplicate repeated in-flight confirmation attempts; review the payment-ID-only recovery flow and retain legitimate reconciliation. Add regression checks for provider-call suppression and legitimate retries. Check edge protection separately without altering it as part of this report.

### PT-02 — Direct upload grant does not sign an upload size restriction

**Provisional severity: medium. Verified grant construction; storage impact not exercised.**

Location: `server/src/storage.js:21` (`presignPut`); later size checks in `exists` and `getObject`.

A grant signed using dummy credentials had `content-type;host` as its signed headers and a 900-second expiry. The signing command supplies Bucket, Key and ContentType, with no ContentLength or policy restricting the maximum upload size. The application checks the 20 MB limit after storage receives an object.

The application-level post-upload limit is present and protects subsequent processing. The remaining concern is acceptance/storage of oversized staging uploads before that check. No real bucket was contacted, no large object was uploaded, and external bucket policy or quota enforcement was not inspected. Actual storage abuse remains conditional on provider-side controls.

Recommended action: enforce size at the upload admission boundary using a provider-supported restricted upload mechanism or a streaming path with a hard byte cap; bound outstanding grants and remove expired staging objects. Retain the existing post-upload checks to cover races and dishonest metadata.

### PT-03 — Missing webhook secret disables signature verification

**Provisional severity: low; conditional on configuration.**

Location: `server/src/donate.js:113`, `POST /donate/webhook`.

With a synthetic webhook secret configured, unsigned requests returned 401 before provider access. With the variable removed, an unsigned event returned 200. An unsigned synthetic `payment.captured` event also returned 200 and caused two mock provider reads. The provider returned a payment that was not a Saakshi donation, which settlement rejected.

The signature boundary fails open when configuration is missing. Production secret presence was deliberately not inspected. Independent payment/order verification still applies; the test did not create a fake paid donation or demonstrate money movement.

Recommended action: fail closed with a service-unavailable response when webhook authentication is unavailable, and add a deployment readiness check that tests secret presence without printing it. Preserve provider verification and idempotent settlement.

## Coverage and limits

| Area | Coverage |
| --- | --- |
| Access control | Dynamic role/tenant/ownership, pending-status privacy and method-bypass probes |
| Misconfiguration | Selected API headers, cookies, exposed-path and malformed-request checks; production edge not tested |
| Supply chain | Six npm audit results; no full provenance or native dependency audit |
| Cryptography/authentication | JWT, session and one-time code adversarial tests with synthetic keys; production TLS/MFA not tested |
| Injection | Selected SQL-shaped input, malicious IDs, schema and mass-assignment checks; no comprehensive browser XSS or every query audit |
| Insecure design | Payment request amplification, upload limits, replay and ledger conservation |
| Integrity | Signed event replay, client-target tampering and financial allocation invariants |
| Logging/alerting | No production logging, alert delivery or retention assessment |
| Exceptional conditions | Selected rollback, unavailable identity provider, malformed bodies and error disclosure checks |
| SSRF/infrastructure | Outbound access prevented by the harness; this is containment, not proof of application SSRF resistance. No port scan, cloud metadata request or cloud configuration inspection |

The source secret scan used a small set of high-confidence literal patterns. It excluded environment files, credential stores, native/APK source, generated bundles and Git history; zero matches does not prove the absence of secrets.

No browser-level stored/DOM XSS assessment, real OAuth-provider integration assessment, edge routing verification, or full production assessment was completed. Prior UI/WebKit concerns were not retested or fixed in this report-only task.

## Reproduction artifacts

- `tmp/pentest-isolation.mjs`: cleared provider settings and loopback-only network guard.
- `tmp/pentest-in-process.mjs` and `tmp/pentest-in-process-results.json`: bounded payment, webhook, upload-grant and response-hardening probes.
- `tmp/pentest-expanded.mjs` and `tmp/pentest-expanded-results.json`: additional HTTP probes.
- `tmp/pentest-source-scan.mjs` and `tmp/pentest-source-scan-results.json`: redacted literal-pattern scan.
- `server/test/security-boundaries-flow.js`, `server/test/security-session-flow.js`, `server/test/security-data-flow.js`: adversarial regression suites.

Artifacts contain no production credentials. Local evidence is not published. Application changes require a separate implementation decision; no finding was fixed during this assessment.
