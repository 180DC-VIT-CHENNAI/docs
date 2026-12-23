---
title: "Independent follow-up differential security review"
description: "Independent follow-up differential security review"
---

# Independent follow-up differential security review

Reviewed on 2026-11-12 using the Trail of Bits differential-review methodology, including source/caller tracing, historical blame, adversarial scenarios and independent execution of the supplied isolated tests. Baseline: `cbc114af2874ef7aca805c309b1d4697dd991f68`. Reviewed input: the uncommitted defensive follow-up patch against that baseline.

## Executive result

**No remaining blocking vulnerability or security regression was confirmed in the reviewed changes.** Recommendation: approve the scoped defensive changes, subject to the full release checks and deployment constraints. Authentication and money movement remain intrinsically high-risk areas; this review is not an exhaustive application or infrastructure audit.

| Remaining confirmed severity | Count |
|---|---:|
| Critical | 0 |
| High | 0 |
| Medium | 0 |
| Low | 0 |

Seven changed server implementation files, three changed HQ implementation files, the responsive harness and both new security flow tests were inspected. Runtime validation independently passed 15 session scenario groups / **107 local HTTP requests**, and **six data security tests**, including 12 distinct allocation-conservation fixtures. No live service, environment file, secret, APK build or deployment was accessed.

## Baseline invariants and changes

| Area | Changed behavior and reviewed invariant | Relevant source |
|---|---|---|
| Automatic Clerk relinking | Replacing the local identity and invalidating all local credentials occur in one transaction; failed compare/update does not transfer an account. | `server/src/auth.js:85-96` |
| Person identity update | Email/Clerk changes invalidate native sessions, HQ cookies and unused native login codes; same-owner name/phone edits retain sessions. Existing manageable-user and donor-account protections remain in place. | `server/src/dashboard.js:260-327` |
| Merge | Kept-account credentials are revoked before duplicate foreign-key migration. Migrated credentials survive only when the live duplicate identity, role, organisation and active state remain unchanged. | `server/src/auth.js:127-169` |
| Credential issuance | App-code creation revalidates the middleware identity under its write transaction; redemption, current account eligibility and session creation share the revocation lock. HQ cookie creation performs the same identity/source-credential check. | `server/src/auth.js:218-298`, `server/src/api.js:91`, `server/src/hq/auth.js:75-89` |
| Donor cause selection | A cause selector cannot disclose private program budget/outcome information without an existing donation from the authenticated donor. Historical/unpublished cause access remains permitted. | `server/src/donor/impact.js:193-199` |
| Allocation overrides | Duplicate IDs are rejected before claiming a batch at both HTTP validation and internal helper boundaries. The consumption loop also skips repeated snapshots defensively. | `server/src/donor/routes.js:87-91`, `server/src/donor/money.js:200-215,253-264` |
| Mobile navigation | Phone navigation becomes a labelled modal portal with its own scroll region, fixed account section, contained keyboard focus, Escape/backdrop/close/link dismissal and root scroll restoration. Desktop navigation remains separate. | `apps/hq/src/components/layout/Sidebar.tsx:47-65,132-153`, `apps/hq/src/hooks/useDialogFocus.ts:11-49`, `apps/hq/src/index.css:1833-1850` |

The database transaction implementation was followed through `server/src/db.js:109-135,163-171`: local SQLite uses `BEGIN IMMEDIATE` and nested savepoints; calls outside an active transaction wait for its serialized tail. The Worker adapter delegates to Durable Object storage transactions. The local tests establish the local driver's behavior; production runtime semantics remain a deployment validation responsibility.

## Adversarial scenarios and verdicts

1. **Former owner reuses a native token, HQ cookie or outstanding login code after an administrator reassigns the account email.** Refuted after the patch: all three credential types are invalidated within the identity update, with statuses 401/401/400. A forced database revocation error rolls back the update, preserving the previous owner rather than performing a partial transfer.
2. **A request authenticates before reassignment, pauses, then issues a fresh credential afterward.** Refuted for the changed issuance paths: `assertCurrentIdentity` compares current identity/role/organisation/active state and, where applicable, rechecks the original native session or HQ-cookie row in the same transaction that issues the credential. Five deterministic pauses cover native/Clerk app-code sources and native/cookie/Clerk HQ-cookie sources; all return 401 after replacement.
3. **Code redemption races account replacement.** Refuted by transaction tracing plus eight local concurrent attempts: either the code is invalidated first or a previously minted session is revoked by the subsequent replacement. No usable native session remains after the replacement finishes. Sixteen parallel replays of one code still create exactly one session.
4. **Same-role merge leaves the kept account's previous owner signed in, or a volunteer code mints a newly privileged administrator session.** Refuted: kept credentials end before migration; the role-changing duplicate case also invalidates migrated credentials. The unchanged live duplicate retains the intended same-identity continuation control.
5. **A donor enumerates a different NGO's private program through `cause`, `causeId` or `programId`.** Refuted for `/api/donor/page`: all three unrelated selectors return 404 without the private sentinel; the caller's own and historical unpublished cause still return 200. The guard uses the authenticated donor ID, not a supplied donor ID.
6. **An administrator supplies one donation ID twice to allocate the same balance repeatedly.** Refuted: HTTP and direct-helper rejection happen before batch claiming; donation amount equals remaining balance plus active allocations. Distinct order, partial retry and concurrent retry controls preserve totals and the requested unique order.
7. **One organisation mutates another organisation's ledger/storage, or a client substitutes donor/program/amount fields in a payment confirmation.** Existing boundaries remain effective: the supplied attacks leave the foreign database snapshot and storage write count unchanged; concurrent confirmations and a signed webhook record one provider-verified donation and one receipt.

No access control was removed without a replacement. Rejected bearer authentication still takes precedence over a valid HQ cookie, preventing silent cookie fallback. Superadmin mobile/HQ-cookie restrictions remain intact.

## Historical context and blast radius

Blame on baseline code traced code issuance/redemption and app-only revocation to `7bfa8ba3` / `4631fd6d` (2026-10-05); identity-change behavior in `updateUser` to `e7c3d2f2` (2026-10-20); and donor-page/override mapping to `802ca0dc` (2026-10-08), with organisation scoping retained from `437330f4` / `8821b668`. The follow-up strengthens those paths; it does not restore a previously removed validation or remove the existing tenant restrictions.

Production call-site counts, excluding definitions and tests:

| Function | Direct call sites | Indirect impact |
|---|---:|---|
| `revokeSessions` | 4 | Relink, both merge decisions and person update; all three locally issued credential types |
| `assertCurrentIdentity` | 2 | Native-code and HQ-cookie creation |
| `createAppCode` | 1 | Authenticated `/auth/app-code` |
| `redeemAppCode` | 1 | Public code/verifier exchange |
| `mergeUser` | 1 | Explicit local merge-users utility, not anonymous HTTP |
| `donorPage` | 1 | Authenticated donor page aggregate |
| `allocateWithOverride` | 1 | Organisation-checked allocation endpoint |
| `consume` | 2 | FIFO and explicit override allocation |

Although direct caller counts are low, authentication changes affect the whole set of users relying on those credentials, and allocation changes affect ledger conservation. Both received deep review rather than being treated as low-risk because of their line count.

## Executed tests and mobile review

Independently executed, without loading an environment file:

```powershell
node --no-warnings server/test/security-session-flow.js
node --no-warnings server/test/security-data-flow.js
```

Both exited 0. The expected rejected-token diagnostics and deliberate SQLite revocation-failure stack are negative-test evidence; they are followed by passing assertions and zero failed scenarios.

The mobile change was source-reviewed and the existing responsive results/screenshots inspected, including 315×740 portrait and 844×390 landscape drawers. The last navigation entries remain scrollable above the fixed account section, close targets are visible, and the background overlay covers the workspace. The harness asserts viewport fit, focus containment/restoration, root overflow restoration, landscape reachability, dismissal routes, desktop resize and scrolled-page position preservation. The root lock saves/restores the original inline overflow value only across the outermost modal and uses a shared stack for nested dialogs. No obvious blocking accessibility or desktop-layout regression was found. This independent review did not run a separate screen-reader or physical iOS/Safari session.

## Limits and release recommendations

- The supplied tests were rerun on the patched working tree, not as a second baseline-versus-patched proof campaign. Their original reproduction evidence is documented by the patch author; this review independently checks the resulting behavior and source invariants.
- No branch, statement or mutation coverage percentage is claimed. Multi-organisation merge states, the entire range of financial reversal/refund histories, all scheduling interleavings and a live Durable Object runtime were not exhaustively explored.
- Already authenticated requests may be in flight during account changes. This patch establishes atomic persistent credential invalidation and prevents the reviewed credential-issuance races; it does not globally serialize every API handler with account updates.
- Clerk provider configuration, provider-side session cancellation, Cloudflare settings, browser extensions, accessibility-assistive technology behavior and existing mobile binaries are outside the isolated tests.
- Complete the full application tests, builds, deployment-target check and read-only live smoke checks before accepting the release. Re-review if authentication, allocation or drawer implementation changes after this snapshot.

## Reviewed server file fingerprints

SHA-256 values of the reviewed working-tree implementation bytes:

```text
server/src/auth.js          8ab3a0155f59827591c8afb950213a7a88c9071e98014f79c713b0b06e910782
server/src/dashboard.js     aee31f371a64eb5705053e1d51673d64ca90e691577c5bb4f06b4f46e7ff844c
server/src/api.js           8d615c006935ba44c44de1be9602e5c95a6778a1ee830d768a1dc270bffefd38
server/src/hq/auth.js       f53c192186a25ad8d08017ee67a60c4b8479c25b3131e2bdc10976d12f3b0292
server/src/donor/impact.js  804a72c6ab68be260915513d74c384b7927605ef98e2a8c93acc7719e25d6148
server/src/donor/money.js   92227213286dc6f20b411a21627aad3b10053b73bc87dff8df7ff013e7b828e8
server/src/donor/routes.js  8f7a9d263e7fe199d2ceced0e4eee838220e386e44ff26f85bca40dbdbe00bda
```
