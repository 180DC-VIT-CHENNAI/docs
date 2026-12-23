---
title: "HQ phone menu and deeper security follow-up"
description: "HQ phone menu and deeper security follow-up"
---

# HQ phone menu and deeper security follow-up

Baseline: `cbc114af2874ef7aca805c309b1d4697dd991f68`. Scope: repair the reported phone navigation and extend the previous security audit with account-lifecycle, donor privacy and ledger-mutation tests. Primary method: Trail of Bits context, variant and differential review; supporting frontend/security skills. No native source, dependency or APK change; no production account/payment/campaign mutation during testing.

## Phone navigation

The old mobile sidebar was `position:static`, while its expanded content used `position:absolute;top:100%`. With no positioned parent, the navigation opened beneath the visible phone viewport. The previous responsive test asserted that opening the menu did not push the workspace down, but failed to assert that the menu itself was actually on screen. A new assertion fails against the old implementation, and a baseline screenshot is retained at `tmp/mobile-menu/before-315.png`.

The replacement uses a viewport-contained side drawer rendered outside the page layout. It has a visible title and 44px close control, backdrop dismissal, a separately scrollable navigation list, and a persistent settings/account area. Keyboard focus stays in the drawer, Escape dismisses it, and focus returns to Menu. Selecting a destination or switching to desktop closes the drawer. Desktop retains its existing sidebar and navigation links. A sticky phone header keeps Menu available while working down a page.

Testing also exposed a shared dialog issue: locking `body` scrolling in the existing `overflow-x:clip` layout reset the working page's scroll position. The shared focus helper now locks the root scroller, retains the existing nested-dialog lock semantics and restores its prior style. Actual viewport taps verify that opening and closing the menu preserve the current page position.

The expanded responsive harness covers 315, 390, 768, 960, 961, 1280 and 1440px; drawer portrait/landscape cases include 315x740, 390x844, 844x390 and 960x540. It verifies visible placement, last-link reachability above the account area, focus containment/restoration, close/backdrop/link/resize dismissal, scroll preservation, both HQ workspaces, and nested dialogs. Superadmin platform tabs are exercised separately. Local Chromium and WebKit evidence is recorded in `tmp/responsive/after` and `tmp/responsive/after-webkit`.

## Additional confirmed security issues

### Retained credentials after identity change — high severity

An authorised email/Clerk identity reassignment or a provider-confirmed deleted-account relink changed the identity attached to a local account without invalidating its old app tokens, HQ cookies and outstanding app-login codes. The baseline tests observed all three credential types still succeeding after each completed transition.

Identity replacement and local credential invalidation now occur in the same transaction. Role/deactivation changes invalidate unused codes as well as sessions. Account merging revokes the replaced kept-account credentials, and credentials transferred from the duplicate survive only if the intended owner's identity, role, organisation and active state are unchanged. Profile-only changes preserve valid sessions.

Sibling race variants were also reproduced: a request authenticated before identity replacement could mint a fresh app code or HQ cookie after invalidation. Five source-credential variants are covered. Issuance now rechecks the observed identity and source app session/HQ cookie inside the mint transaction, without external provider calls under the database lock. Code redemption and app-session creation likewise share a transaction.

Evidence and exact scenarios: [deeper auth review](security-deep-auth-review.md), `server/test/security-session-flow.js` — 15 groups / 107 local HTTP requests, including concurrent replay, redemption/reassignment schedules, deliberate rollback failures, merge variants and actual Clerk RS256/JWKS validation against an ephemeral local identity provider.

### Private programme details through donor cause selection — medium severity

`donorPage` used an arbitrary valid programme ID selected through `cause`, `causeId` or `programId` to calculate and return its impact method. A donor with no relationship to that private programme could receive its name, reporting period, aggregate budget, verified outcomes and unit cost. Other donor queries already scoped donation records; the selected impact-method calculation did not.

An explicit cause selection now requires a donation relationship belonging to the signed-in donor before any programme calculation. An unrelated private programme and a missing programme both return 404. Historical donors retain their own records after a programme is completed, unpublished or a donation is refunded. No public programme publishing rule is widened.

### Repeated IDs in allocation overrides — medium severity

The override API accepted duplicate donation IDs. Its ordered pool could then contain the same pre-update donation snapshot twice, creating allocations exceeding the donation's original amount while its remaining balance did not reflect the repeated spend. This affected the bookkeeping ledger and required an authorised organisation administrator; it did not itself transfer funds through Razorpay.

The request schema and internal override helper now reject repeated IDs before claiming a batch. The shared consumption loop also refuses to consume the same donation snapshot twice. Legitimate unique ordering, partial funding and retry behavior are preserved. No existing donation or allocation was automatically edited.

`server/test/security-data-flow.js` has six groups covering these two findings plus foreign-ledger/storage mutations, notification/export isolation and signed payment replay with forged client target fields. Twelve valid conservation scenarios use fractional amounts, different unique orders, partial top-ups and concurrent allocation requests; donation and batch totals remain consistent. Both the request boundary and direct internal override helper are exercised.

For reproducibility, the current test was run against a separate source archive pinned to baseline `cbc114a`, sharing only the unchanged dependency installation. The baseline reached the safety assertions and failed with private-cause HTTP200 instead of404 and allocation totals exceeding their donation. Four unrelated controls passed. Baseline stdout/stderr is retained at `tmp/security-data-baseline-output.log`; the patched six groups pass. These are local runtime proofs, not production exploitation tests.

## Review and release verification

The independent [follow-up differential review](security-followup-differential-review.md) inspected changed authentication/privacy/allocation paths, historical context, callers, tests and drawer behavior. It found no confirmed remaining blocker in that scope. The new flow files are automatically discovered by the existing CI glob. The expanded responsive harness continues in the HQ CI job.

Release gates: all backend unit/flow suites, HQ type/unit/routing/responsive/build checks, current dependency audit, Worker dry-run, target-account verification, and read-only production smoke checks after the authorised saakshi-only deployment. PR review and exact-head passing CI are required before merge. Final deployment/CI identifiers are recorded in the PR and handoff.

## Limits

Tests use disposable SQLite and loopback/in-memory provider stand-ins with no environment-file reads. They do not establish that these weaknesses were exploited in production or audit historical production ledger contents. No live data repair, external session-policy change, provider configuration change or production penetration/load test was performed. Native dependency advisories, Firebase/Clerk/cloud policy verification and direct-to-storage staging cost exposure remain the previously documented scope limits. Desktop WebKit exercises an additional engine; it does not certify every physical iPhone, Safari version, assistive technology or network condition.
