---
title: "Deeper authentication and session review"
description: "Deeper authentication and session review"
---

# Deeper authentication and session review

Reviewed on 2026-11-12 using Trail of Bits context-building, root-cause variant analysis and adversarial patch validation principles. Baseline: `cbc114af2874ef7aca805c309b1d4697dd991f68`. This review extends the earlier context/variant dossiers with executed account-lifecycle tests. It does not repeat the earlier claim that assumptions alone establish a vulnerability: the findings below were reproduced through actual application HTTP routes before implementation changed.

## Scope and isolation

New test: `server/test/security-session-flow.js`. It creates a new random SQLite file, ephemeral RSA signing key, test-only application signing secret and local Clerk API stand-in. A global fetch guard rejects all external hosts; the one Clerk JWKS URL is answered in memory with the ephemeral public key. Clerk RS256 signature and authorized-party verification still run through the actual installed Clerk SDK. There are no module mocks, source-extracted authentication functions, production account requests or credential reads. Database fault injection and all mutations target the throwaway database only. No APK changes are involved.

The source trace followed `identify` and its app/Clerk token branches (`server/src/auth.js:38,55,187`), automatic registration/relink (`auth.js:73`), code redemption/session minting (`auth.js:233`), HQ session-cookie resolution/role guard (`server/src/hq/auth.js:20-45`), organisation admin person updates (`server/src/dashboard.js:260`) and shared serialized transactions (`server/src/db.js:154-171`). These are the trust boundaries for native sessions, Clerk sessions, HQ cookies and one-time native login codes.

## Confirmed finding: locally issued credentials survived sign-in identity replacement

**Severity: high. Confidence: high, runtime reproduction.** The prerequisite is possession of a previously valid credential for an account whose sign-in identity subsequently changes; this is a retained-access issue rather than an anonymous login bypass.

Two externally reachable account transitions shared the root cause:

1. An authorised organisation admin changed a staff account's email to an address associated with a different Clerk identity. `updateUser` changed the local email/Clerk ID but only revoked credentials when role or active status changed.
2. A new verified Clerk identity replaced an old Clerk ID after the provider confirmed the old identity was deleted. The existing fail-closed relink protection correctly required provider 404, but the successful identity swap did not end the old account's native/HQ credentials or unused native login codes.

All three credential types refer to the stable local user ID. Changing `users.clerk_id` therefore did not itself prevent old native bearer tokens, HQ cookies or outstanding codes from authenticating as the replacement identity's local account.

The baseline test executed both transitions and observed:

| Old credential after completed identity change | Required result | Baseline result |
| --- | ---: | ---: |
| Native bearer token, GET `/me` | 401 | 200 |
| HQ cookie, GET `/hq/api/auth/me` | 401 | 200 |
| Unused code + verifier, POST `/auth/app-token` | 400 | 200 |

The run reached `SESSION_IDENTITY_REASSIGNMENT_ASSERTION_REACHED` and `SESSION_DELETED_RELINK_ASSERTION_REACHED` before failing the actual access assertions. The initial complete reproduction made 59 local HTTP requests; its other eight scenario groups passed. Thus the failures were not caused by an import, provider connection, test key or fixture error.

## Patch and consistency rules

`register` now performs its conditional Clerk-ID replacement, credential invalidation and relink audit inside one database transaction (`server/src/auth.js:88-95`). The existing conditional predicate still rejects an identity changed by another request while the provider check was in flight. The provider check remains outside the write transaction; the transaction never assumes its earlier row is still current.

The shared `revokeSessions` now revokes active app sessions, deletes HQ sessions and consumes outstanding one-time codes (`auth.js:277-284`). Organisation-admin updates invoke it for a changed email or Clerk identity as well as existing deactivation/role-change conditions (`dashboard.js:298-302`). Callers pass their transaction handle explicitly; a direct standalone helper call creates its own transaction. The update and all invalidation therefore either commit together or roll back together. Name/phone-only profile updates preserve sessions.

Code consumption, current-user eligibility checks and native session creation now share the same transaction as the identity-change lock (`auth.js:233-253`). Otherwise a request could consume a code before invalidation and create its native session after invalidation finished. A valid code rejected because the user became inactive/pending/platform-only remains consumed, preserving the previous one-time behavior. Wrong verifiers still do not consume a code.

### Sibling variant: credential issuance after authentication became stale

**Severity: high. Confidence: high for the invariant failure, using deterministic local scheduling.** Ending existing credentials is insufficient if an already authenticated mint request can insert a fresh credential after the identity replacement transaction completes. Test-only Express layers paused requests between the real authentication middleware and real mint handler, completed a real identity replacement through the organisation-admin route, then resumed the original requests. Before the issuance guard was added, every tested variant returned 200: app-code minting from native and Clerk bearer tokens, plus HQ session minting from native bearer, Clerk bearer and HQ cookie sources. Each run emitted its `SESSION_STALE_MINT_*_ASSERTION_REACHED` marker before the safety assertion; the required result was 401. These controlled pauses model the trust-boundary interleaving, not a claim that an unauthenticated attacker can install server middleware.

`assertCurrentIdentity` now rechecks active status, the observed Clerk ID, role and organisation under the mint transaction; native session sources must still be unrevoked and HQ cookie sources must still exist and be unexpired (`auth.js:288-296`). `/auth/app-code` supplies the middleware's caller snapshot, and `createAppCode` validates it before insertion (`auth.js:218-229`; `api.js:91`). HQ cookie resolution retains its internal session hash marker and the mint route revalidates that source within the insertion transaction (`hq/auth.js:29-31,78-85`). Internal markers are excluded by the existing public-user response projection. There is no provider request inside these new transaction checks. All five resumed stale mint requests now return 401.

### Sibling variant: duplicate-account merge retained the replaced row's credentials

**Severity: medium in its current trusted local administrative tool; high potential impact if exposed without equivalent controls. Confidence: high, runtime reproduction.** `mergeUser` is called by the explicit local merge-users tool, not an anonymous HTTP endpoint. It migrated all user foreign keys and replaced the kept row's Clerk ID, but previously invalidated only app tokens when the duplicate's role changed. A same-role merge left the replaced kept identity's native token, HQ cookie and outstanding code usable. The regression reproduced all three statuses as 200 after emitting `SESSION_MERGE_IDENTITY_ASSERTION_REACHED`.

The merge now invalidates kept-row credentials before migrating duplicate foreign keys (`auth.js:131-134`). Migrated duplicate credentials are invalidated as well if its resulting role, Clerk identity, organisation or active status changes (`auth.js:163-167`). The intended same-owner duplicate session continuity remains when those properties are unchanged; the existing merge-flow explicitly covers that behavior and still passes. A new role-changing merge case confirms that a previously issued volunteer code cannot create a newly privileged admin session. The existing data, profile and camp-assignment merge assertions also remain passing.

No database schema, JWT format, native request/response payload, role set or organisation scope changed.

## Executed coverage

The patched session flow passed **15 scenario groups / 107 local HTTP requests**:

- Wrong verifier refusal without consumption; 16 concurrent redemptions produce exactly one native session; replay is rejected.
- Expired codes and inactive/pending/platform-only accounts cannot mint native sessions; eligibility rejection still consumes a valid code.
- Requests reload current role, organisation and active state; revocation/logout prevents reuse.
- HQ cookie expiration, bad-bearer precedence and role-change invalidation.
- A foreign organisation cannot mutate or revoke another account; the target session remains valid.
- Same-owner name/phone changes preserve both native and HQ sessions.
- Actual RS256 Clerk SDK verification accepts the local signed control and rejects a mismatched authorized party.
- Existing live Clerk identity and provider outage both refuse automatic relinking without changing the local Clerk ID.
- Email/Clerk reassignment and deleted-Clerk relink invalidate all three old credential types.
- Eight concurrent code-redemption versus identity-reassignment attempts leave no usable native session after the reassignment completes, regardless of which operation succeeded first.
- An injected SQLite failure during revocation rolls back the identity change; the prior owner and unused code remain intact rather than leaving a partial transfer.
- Same-role duplicate merge ends the replaced kept identity's credentials while preserving the unchanged live duplicate's intended session; a role-changing merge also consumes the duplicate's outstanding code.
- Five deterministic authentication-to-mint pauses cover native/Clerk app-code sources and native/Clerk/cookie HQ session sources; all stale mint requests are refused after identity replacement.

Run directly without loading an environment file:

```powershell
node --no-warnings server/test/security-session-flow.js
```

The existing CI flow glob includes every `server/test/*-flow.js`, so this flow enters CI without a special test-runner flag. Existing `register-flow.js`, `merge-flow.js`, `superadmin-flow.js` and `hq-flow.js` all passed after the final issuance/merge patch, using fresh SQLite and local providers. The 30 server unit tests also passed during this review. The injected database error and rejected-token diagnostics are expected negative-test output, not unexplained test failures.

## Refuted candidates and limits

Concurrent code redemption itself was already atomic in the baseline's conditional `UPDATE ... RETURNING`; the 16-request test confirmed only one success. Current role/organisation/active changes also already affected subsequent authenticated requests because permissions are read from the database, not trusted from token claims. The new finding concerns persistent credentials surviving identity replacement, not those already enforced controls.

This suite does not prove every possible distributed scheduling order. The eight race attempts complement the source transaction invariant; the SQLite failure test proves rollback behavior on the local driver. Cloudflare Durable Object storage uses the corresponding transaction API, but this local test does not replace deployment-runtime checks. Provider rate limits, live Clerk settings and provider-side session cancellation are outside this isolated run. Already authenticated requests can be in flight while an account changes; these tests establish that old persistent credentials cannot authenticate subsequent requests after a successful identity replacement.

The review is deliberately bounded to authentication/session lifecycle and account tenant mutation. It is not a claim that all application security issues or cloud configuration risks have been eliminated.
