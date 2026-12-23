---
title: "Security variant analysis"
description: "Security variant analysis"
---

# Security variant analysis

Date: 2026-11-11. Scope: repository application source and tests under `apps`, `server`, `frontend`, `prototypes`, and `scripts`, starting from baseline `78e2c3cc5ec5758eaa6525a1c097824573f2bb3d`. Method: Trail of Bits `variant-analysis` five-step direct workflow, with baseline calibration, one-axis search expansion and explicit refutation. No production exploitation or credential access was performed. Counts below describe search-result lines at the time of the sweep, before the additional Telegram patch; they are not vulnerability counts.

## Root causes and calibration

**CSV:** User-controlled spreadsheet cell text reaches an exported CSV without making formula prefixes literal. CSV quoting alone does not neutralize spreadsheet formulas. The original browser helper at baseline `apps/hq/src/pages/Volunteers.tsx:138` was:

```ts
const csvCell = (v: string | null) => (/[",\r\n]/.test(v ?? '') ? `"${(v ?? '').replaceAll('"', '""')}"` : v ?? '');
```

`git grep -n -F 'const csvCell = (v: string | null)' HEAD -- .` found exactly one baseline line. This establishes the calibration point before widening to independent server serializers and whitespace/control-prefix variants.

**Submitted evidence:** Finalization must establish that reviewed evidence and its consent/classification cannot subsequently change through older upload capabilities or an operation that observed an earlier uploading state. Baseline `api.js` completion used `UPDATE evidence SET uploaded = true WHERE id = $1` without a report-state predicate; `git grep -n -F` of that exact SQL found one baseline line. A still-valid staging PUT could also replace the bytes referenced by a finalized report.

## Search ladder and stopping points

All `rg` commands below used the repository root, directories `apps server frontend prototypes scripts`, and excluded `**/package-lock.json` and `**/node_modules/**`. Source, tests, native code and legacy/prototype directories were included. The full invocation and result inventory is preserved locally in ignored `tmp/security/variant-searches.json`.

| Step | Pattern | Result lines | Interpretation |
| --- | --- | ---: | --- |
| CSV baseline | exact helper declaration above, `git grep -F HEAD` | 1 | Original unprotected browser serializer |
| CSV definition | `(const csvCell\|function csvCell)` | 2 | Current browser/server helpers; both now guarded |
| CSV sink expansion | `map\(csvCell\)\|text/csv` | 6 | Browser export, two server serialization paths, CSV MIME declarations and import control |
| CSV format expansion | `CSV\|\.csv\|csvCell` | 48 | Mostly imports, tests and download callers; more than half are not serialization sinks, so expansion stopped |
| Evidence baseline | exact completion SQL above, `git grep -F HEAD` | 1 | Original missing finalization predicate |
| Evidence SQL expansion | `INSERT INTO evidence\|UPDATE evidence` | 8 | Production API, Telegram and test fixture writes |
| Consent sibling data | `INSERT INTO consents\|UPDATE consents` | 2 | API and Telegram production insertion paths |
| Capability expansion | `presignPut\(\|PutObjectCommand\|await write\(\|copyObject\(` | 8 | Client-presigned staging writes, server storage wrappers/copying, Telegram server writes |

The search was widened by operation, then sibling persistent state, then storage capability. It was not widened to arbitrary SQL mutations because that would lose the submitted-report invariant and introduce mostly unrelated results.

## Confirmed variants and disposition

### CSV control/whitespace prefixes — medium severity, high confidence

Server exports already neutralized immediate `=`, `+`, `-`, `@`, tab and carriage return prefixes, but omitted leading whitespace/BOM followed by a formula and leading newline. The browser serializer omitted formula protection entirely. The server `sendCsv` path serves camp, expense and volunteer exports; a separate volunteer-import response also serialized rows through the same helper. All discovered production serializers now call guarded helpers (`server/src/csv.js`; `apps/hq/src/utils/csv.ts`). Tests cover formula operators, whitespace, tab, CR, LF, BOM, quoted names and ordinary/null values (`server/test/csv.test.js`; `apps/hq/test/csv.test.ts`).

The patch preserves RFC-style comma/quote/newline escaping. It treats potentially executable text as literal text rather than changing application data. Import parsing and existing download transport are not CSV sinks and were refuted as variants. Spreadsheet behavior varies by product and re-saving format; these tests establish emitted bytes, not universal spreadsheet execution guarantees.

### Late completion and source overwrite — medium severity, high confidence

The primary app fix uses a server-only random sealed destination, copies before committing finalization, rechecks uploaded source references transactionally, and refuses noncompleted late completion when the report is no longer uploading. The finalization copy's destination is never returned from the upload-signing route. The local evidence-integrity suite exercises old-URL overwrite, completion/finalize races, retry MIME/kind changes, copy failure and size bounds (`server/test/evidence-integrity-flow.js`). This report does not substitute for the suite's execution evidence or actual provider configuration verification.

### Telegram late upload, consent and classification — medium severity, high confidence

The whole-repository sibling sweep found a second reporting channel. Baseline Telegram `upload` awaited provider download and storage write, then inserted an already-uploaded evidence row without checking whether its report had since finalized. The webhook dispatches updates concurrently. A delayed photo download can therefore start in `collecting`, while later Done/count updates finalize the report; the download then inserts evidence into that finalized report. `recordConsent` and `setKind` similarly trusted conversation state without durable report-state checks.

The patch adds an in-transaction `openReport` check tying report ID, volunteer ID, active volunteer role, linked Telegram identity, organisation and `uploading` state together. Consent and finalization change conversation state in the same transaction; upload inserts/audits and classification writes occur only after the check. Done/count transitions also refuse stale state. Closed-report attempts receive a helpful message without advancing session state. Download byte counting now cancels bodies exceeding 10 MB even if provider metadata understates their size (`server/src/telegram.js`).

Runtime evidence: `server/test/telegram-integrity-flow.js` uses fresh SQLite and local Telegram/S3 servers. A delayed real provider response is released after actual Done/count/finalization updates. Against a module extracted from baseline commit `78e2c3c`, the harness reached `TELEGRAM_LATE_UPLOAD_ASSERTION_REACHED` and failed the safety assertion with evidence count **2 instead of 1**. Against the patched module the identical scenario passed, along with stale consent/classification/session, declared/streamed size and deactivation-during-download cases. Existing `server/test/hq-flow.js` also passed after the patch.

Telegram's ordinary file write is not a still-valid client PUT capability: the server chooses random object keys and never signs Telegram upload links. That specific overwrite variant was refuted. A late rejected operation can leave an unreferenced server-uploaded object; no destructive storage cleanup was added.

## Additional identity and browser boundary review

### Stale-email Clerk relink — high severity, high source confidence; narrow patch applied

`register` previously replaced a non-null different Clerk ID whenever a new Clerk identity verified the local stored email. If the old identity still existed after changing its primary email, the local email could be stale. A new identity verifying that old address could receive the existing account's admin role and organisation. The ordinary-account `fromClerkToken` path did not recheck email ownership on every request, and no Clerk email-sync webhook was found. Clerk's uniqueness of *current* verified email does not prove an older stored local address is still owned by the old identity.

The patch calls `ensureClerkRelink` before replacing an existing identity. Only a provider-confirmed 404 permits replacement; an existing identity returns 403 with a contact-team message, and outages/authorization errors fail closed. The SQL update also checks the previously observed Clerk ID so a concurrent identity change cannot be overwritten. Unlinked invitations and identical IDs preserve prior behavior. `server/test/clerk-relink.test.js` passed three focused mocked-identity cases covering the live changed-email identity, confirmed deletion, outage/error responses and preserved cases. This test directly executes the gate; it is not a live Clerk/production account takeover test. Unrelated explicit user merge logic was not changed.

### Missing Origin on HQ writes — informational, no browser exploit established

`sameOrigin` permits an absent Origin header. This alone is not a demonstrated browser CSRF: a cross-site POST normally carries Origin and is rejected, while explicit SameSite=Lax excludes the HQ cookie from cross-site unsafe requests. An opaque `Origin: null` has no matching host and is rejected. Same-site but cross-origin POSTs still carry a mismatching Origin; JSON fetches additionally face browser cross-origin constraints. A scriptable HTTP client can omit Origin but does not thereby obtain another user's cookie or bearer token.

The existing host-only comparison is not a full scheme/host/port origin comparison; deployment HTTPS/HSTS configuration and browser-specific behavior remain outside this pass. No exploit that bypasses the cookie policy and supplies a victim session was established. This is retained as a boundary to test, rather than labeling the bare absent-header branch an exploitable CSRF vulnerability.

## Preserved boundaries and regression guards

- No new role or organisation access is granted; field managers remain excluded from HQ.
- Existing mobile payload formats, native build and APK are unchanged.
- New security flows use local stubs and fresh SQLite. No live email, payment, campaign or bucket mutation is part of the tests.
- CI should run both CSV unit suites, the evidence integrity flow, the Telegram integrity flow and Clerk relink tests. The Telegram race must assert database evidence count after finalization, not merely response wording.
- Source-review rule: every `INSERT/UPDATE evidence/consents` writer must establish durable report ownership and `uploading` state in the same serialized transaction, or document a trusted non-volunteer mutation contract. Every CSV output must map cells through `csvCell`. These are review rules rather than broad regex blockers: fixtures and internal trusted writers need semantic triage.

This hunt covered two known root-cause families and two adjacent authentication questions. It does not establish that all security bugs in the application or external services have been found.
