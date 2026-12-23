---
title: "Saakshi routing, mobile UX and security release"
description: "Saakshi routing, mobile UX and security release"
---

# Saakshi routing, mobile UX and security release

Date: 2026-11-11. Baseline: `78e2c3cc5ec5758eaa6525a1c097824573f2bb3d`. Primary methodology: Trail of Bits audit context, variant analysis, differential review and isolated post-patch validation. Supporting frontend and security skills were also used.

## Confirmed issues and changes

| Issue | Change | Verification |
| --- | --- | --- |
| Stale stored email could transfer an existing account's permissions to a new Clerk identity | Require provider-confirmed deletion before replacing a different linked identity; fail closed on live identities/provider errors; compare old ID in update | Three Clerk relink tests; existing merge and registration flows |
| A previously issued upload URL could overwrite submitted/reviewed evidence | Copy accepted evidence into random server-only sealed keys before atomically finalizing | Evidence integrity flow overwrites the original PUT URL and verifies sealed bytes remain unchanged |
| Presign/completion/consent writes could race finalization | Recheck durable status in serialized transactions; late completion refused; finalization verifies its copy snapshot | Controlled completion/finalization interleavings, consent audit ordering, copy failure/retry |
| Telegram late downloads, consent and file classification could mutate a sent report | Transactional ownership, active membership and report-state guards; atomic session transitions | Telegram integrity flow: baseline late upload fails at 2 rows versus 1; patched passes |
| Evidence buffers lacked an application size bound | 20 MB evidence limit at HEAD, immutable copy and streamed reads; Telegram's existing 10 MB policy now enforces actual streamed bytes | Oversized metadata, staging overwrite, copy-time replacement, missing/lying length and normal reads |
| Changed-format upload retries could sign a key different from the stored evidence row | Reject changed file extension/kind under the same client UUID | Retry metadata tests and unchanged-row assertions |
| Spreadsheet exports could evaluate untrusted formula cells | Shared CSV encoders neutralize formula/control/whitespace prefixes and preserve RFC quoting | Both unit suites; isolated baseline/patched runtime validation and 5,000 seeded inputs |
| Authenticated API responses lacked an explicit cache policy | Default API responses to `Cache-Control: no-store` | Integrity and 185-request access-boundary matrices assert policy |
| HQ callback/deep-link destinations were lost or duplicated between Worker and router | Shared route manifest; preserve only validated local staff destinations; resolve superadmin role before redirect | All 21 admin workspace routes, deep-link/query, malicious-return, session-loss and superadmin regression checks |
| Mobile login offered incompatible destinations for some roles | Field managers use the app; superadmins use platform HQ; pending accounts receive an application-status destination | Controlled real dashboard/app-handoff component tests; no APK rebuild |
| Public mobile navigation crowded the header | Native collapsible menu with identical links, keyboard close and progressive enhancement | Phone/tablet/desktop widths 315–1440; desktop header/link/type comparison |
| HQ menus, tables and dialogs were difficult to use on phones | Overlay navigation, scrollable tables and hint, viewport-constrained dialogs, touch targets, nested focus trapping, Escape and trigger restoration | 37 responsive page/state checks, screenshots and nested-dialog assertions |
| Web/build dependencies had published advisories | Update compatible web tooling/locks; HQ router and Vite security upgrades; scoped patched minimatch override for legacy/prototype lint tools | Six web/backend manifests report zero npm advisories; builds and HQ browser checks |
| Router upgrade changed lazy-navigation loading behavior | Explicitly retain immediate route updates with the existing inner loading boundary | Loading regression verifies shell remains mounted and child resolves |

The previously shipped custom 404s, pending-NGO status and NGO approval email/PDF guide remain covered by the existing release/flow tests. Campaign content, existing accounts, live donations and the APK were not edited by this release.

## Security coverage and evidence

Read-only source/lock review plus local runtime tests; fresh SQLite databases and local Clerk/S3/Telegram/Razorpay/SMTP/AI stand-ins. No production penetration/load test, registration, payment, manual email or test campaign was performed.

- Backend unit suite: 30 tests, including Clerk gate, CSV, mail/PDF, registration settings and worker rules.
- All 16 backend `test/*-flow.js` suites passed locally and run automatically in CI; new evidence, Telegram and access-boundary suites are included by discovery.
- Access matrix: 185 requests covering every declared HQ GET route for pending/donor/volunteer/field-manager roles; cross-tenant read/write denial; forged role claims ignored; mass assignment; SQL/path payloads; invalid/expired JWTs; revoked and inactive accounts.
- Existing organisation, donor privacy and payment suites test cross-tenant evidence, records and finances; signed confirmation, provider capture verification and duplicate settlement.
- HQ: seven unit tests, typecheck, production build, routing/handoff/loading checks and 37 responsive checks. Dashboard/prototype/legacy builds and mobile TypeScript check also run locally. The unused legacy frontend lint command reports an existing `set-state-in-effect` issue in `src/donor/useDonorData.ts`; this file is unchanged and is not deployed by the Worker.
- Worker deploy dry-run bundles successfully. Post-deployment smoke checks are read-only and recorded in the release result.

Detailed supporting reports: [context](security-audit-context.md), [variants](security-variant-analysis.md), [differential review](security-differential-review.md), [isolated CSV validation](security-post-patch-validation.md), [mobile plan](mobile-ux-plan.md).

The heuristic scanner examined 280 text/source files in its recorded snapshot and produced 96 secret-pattern and 26 code-pattern flags. Triage found test credentials, base64/integrity-hash false positives, and the public Firebase Android API identifier rather than a confirmed leaked authentication secret. SQL flags were parameterized queries with trusted column/scope fragments or the internal SQLite executor, not demonstrated SQL injection. Matched values are not included in reports. The scanners are heuristics, not comprehensive taint analysis; source review and runtime tests supply the security evidence.

## Trust boundaries and remaining limits

| Boundary / STRIDE concern | Protection examined or added | Owner / remaining verification |
| --- | --- | --- |
| Browser/native → Clerk/API: spoofing and stolen sessions | Signature/issuer checks, DB roles, active/revoked session checks, one-time state-bound app codes, safe callback paths | Technical.vitc account administrators: enforce appropriate Clerk MFA/session policy. Generic credential-theft DREAD 8.2 is a planning score, not a discovered compromise |
| API → SQLite Durable Object: tampering/elevation | Parameter binding, transaction serialization, tenant/owner scope, mass-assignment allowlists | Application maintainers: retain negative access matrix for every new route |
| Browser → HQ cookie writes: request forgery | HttpOnly/Secure host cookie, SameSite=Lax, cross-origin write refusal | No reachable absent-Origin browser exploit established; full deployment TLS/HSTS and third-party browser behavior not independently audited |
| Mobile/Telegram → R2 → reviewer/AI: tampering/DoS | Sealed evidence references, atomic status guards, bounded reads and copy validation | Direct presigned PUT can still store oversized staging data before server rejection; bucket lifecycle/quota policy needs account-level review. No destructive cleanup or APK protocol change was introduced |
| Razorpay → settlement: spoofing/replay | Independent captured-payment/order lookup, server notes, checkout HMAC, idempotent settlement | Webhook HMAC is conditional on configured secret; external provider configuration is not certified by local tests |
| API → SMTP/AI/notification providers: disclosure/availability | Escaped mail content, attachment tests, bounded reads, provider-failure/retry tests | Provider credentials/access, retention, quotas and monitoring require ongoing account administration |

Firebase API identifiers are public by design; API restrictions, Firebase rules and App Check were not verified here. Native dependency advisories were observed during audit, but native locks/source/binaries are intentionally unchanged under the no-APK-change constraint; this web release does not claim to patch the installed Android binary. Similarly, no live secret rotation, cloud policy change, broad WAF rule, unrelated Worker change or database migration is part of this release.

R2 copy behavior is exercised against a local S3 stand-in and the Worker bundle, not a live evidence write. Storage copy/read permissions are therefore an external assumption; copy failures leave a report uploading rather than falsely finalized. The prior Worker version is the rollback target recorded before deployment.

Zero dependency advisories and passing tests do not establish an attack-proof application. This report separates confirmed repaired code paths from cloud settings, native scope and provider behavior that have not been certified.
