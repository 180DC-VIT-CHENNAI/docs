---
title: "Security differential review"
description: "Security differential review"
---

# Security differential review

Review date: 2026-11-11. Baseline: `78e2c3cc5ec5758eaa6525a1c097824573f2bb3d`. Input: the uncommitted routing/mobile/security patch on `saakshi-routing-flow-fixes`, inspected before subsequent remediation. Line references below identify that reviewed snapshot and may move after fixes.

## Executive assessment

**Recommendation: conditional on the release owner's final validation matrix.** No new authorization bypass or secret exposure was established in the inspected patch. The two findings below were returned to the implementation owner, remediated, and covered by the successful local runtime checks recorded in the validation update. Their descriptions preserve the original review evidence rather than describe the final code as still vulnerable.

| Severity | Confirmed findings | Evidence |
| --- | ---: | --- |
| Critical / High | 0 | No such finding established in this scoped review |
| Medium | 2 | One local runtime reproduction; one complete source-to-sink trace |

Both medium findings are remediated for the application behavior tested below. Residual direct-to-storage upload cost exposure and live provider assumptions remain explicitly out of the local proof.

This is a focused differential review, not certification that the entire application or its cloud configuration is secure. The reviewed scope includes the server upload/storage/CSV changes, API response headers, HQ callback routing, Worker page routing, and dashboard/native handoff role selection. Dependency lockfile contents, mobile binaries, and Cloudflare/Clerk/R2 configuration were not independently audited here.

## What changed and why it matters

| Component | Security effect | Risk |
| --- | --- | --- |
| `server/src/api.js`, `evidence.js`, `storage.js` | Copies finalized evidence to server-only keys and atomically switches references; adds status checks around presign/complete | High: mutable evidence and external storage boundary |
| `server/src/csv.js`, HQ CSV helper and call sites | Quotes CSV and neutralizes formula/control prefixes | Medium: untrusted data reaches spreadsheets |
| API middleware | Defaults JSON/API responses to `Cache-Control: no-store` | Medium: authenticated data caching |
| HQ route manifest, `App.tsx`, `Login.tsx` | Preserves validated local deep links through login; resolves role before workspace routing | Medium: authentication return destination |
| Admin `App.tsx`, `AppLogin.tsx` | Restricts native handoff to supported roles; sends superadmins to platform HQ | Medium: role handoff |

## Findings

### DR-01 — Medium: changed-MIME retry signs a different key from the evidence row

**Reviewed location:** `server/src/api.js:293`, with the retry lookup at lines 286–290. **Introduced by the patch.**

An authenticated volunteer can presign a JPEG receipt, then repeat the request with the same `client_uuid` and submission but `content_type: image/png`. The retry returns the original evidence ID but signs the newly computed `.png` key. The row still points to `.jpg`. Uploading the returned URL cannot satisfy completion of the original row unless the original key already exists; if it does exist, completion can accept stale original bytes instead of the bytes the retry just uploaded. This does not give access to another user's evidence, but it breaks upload retry correctness and can associate the wrong receipt with a report.

Local proof: `node --no-warnings tmp/security-review-retry.mjs`, derived from the throwaway SQLite/S3 integrity fixture. The run printed `extensionMismatch:true`: persisted key ended `.jpg`, returned URL key ended `.png`. No production service or credential was used. The ordinary integrity assertions also passed in that run. The first sandbox run was unable to connect to localhost; the successful run used permitted local networking.

Baseline comparison: baseline `api.js:278` signed `ev.object_key`. This patch intentionally avoids returning a sealed key, but substituting the new request's key creates the mismatch. The fix should reject a changed key/extension or incompatible metadata on retry with 409, while preserving a same-file retry and never presigning `sealed/` for PUT.

Required tests: same-MIME retry preserves ID/key; changed extension is rejected; a previously completed/finalized file never yields a sealed PUT URL; rejected retries leave the evidence row unchanged.

### DR-02 — Medium: uploaded evidence lacks a bound before copying and buffering

**Reviewed locations:** `server/src/storage.js:18–21`, `storage.js:45–49`, `server/src/api.js:306–313`, `server/src/evidence.js:17`, and `server/src/worker.js:165`. **Pre-existing root cause; the new copy stage adds another consumer.**

Attacker: an approved, authenticated volunteer with access to their own uploading submission. The presigned PUT constrains content type but has no application size limit. Completion only checks object existence. Finalization copies that object; later AI processing reads the complete object into a Buffer using `transformToByteArray()`. A volunteer can therefore submit an oversized object through the supported upload interface and cause avoidable storage work and Worker memory pressure when processing reaches it. JSON request limits do not constrain direct-to-R2 upload bodies.

Evidence is source-based, not a production denial-of-service test. No large object was uploaded anywhere. Exploitability is moderate because an approved volunteer account is required. The scope is the shared API/cron Worker and associated storage resource use.

Remediation should validate object metadata size before accepting completion and before sealing, then enforce a bounded read as well. Checking only completion is insufficient: the still-valid staging PUT can replace the object after a HEAD check. Validate the immutable copied object before committing the finalized reference, or use a storage condition tied to the exact inspected object. A bounded stream read must abort without buffering beyond the cap. Existing valid files below the documented cap must continue to work without changing the APK protocol.

Required tests: oversized metadata is rejected without finalizing; replacement between completion and sealing cannot bypass the bound; a lying/missing content-length cannot make a read accumulate unbounded bytes; ordinary image/audio/PDF uploads still complete.

## Accepted patch properties and refuted candidates

- **Finalize races:** source copies run outside the database transaction. The transaction rechecks submission status and the exact evidence ID/source key set. An upload completed between the snapshot and commit produces a missing prepared copy and a retry error; an upload completed after commit is rejected by the conditional status update. Two finalize calls can create unused copies, but only one transaction advances status and reference state. No path that returns a sealed PUT URL was found. Deterministic interleaving tests remain necessary.
- **Cross-organisation access:** `ownSubmission()` joins through camps and requires both volunteer ownership and current organisation. Evidence completion repeats those constraints. Existing checks from the November 5 hardening remain present.
- **CSV:** both browser-generated volunteer exports and the server's two export families now invoke a formula-aware helper. The regex covers formula prefixes after whitespace/BOM and leading tab/CR/LF. Normal comma/quote/newline quoting remains present. This is a meaningful improvement; spreadsheet save/re-open behavior remains outside the CSV serializer's control.
- **API caching:** the first API middleware adds `no-store`, including errors. The explicitly public media routes can deliberately override it; HQ evidence redirects and donor photos already set private/no-store. No authenticated response newly marked public was found.
- **Callback redirect:** `safeHqReturnTo()` checks the parsed origin against a fixed origin and limits paths to known staff pages. Absolute URLs, protocol-relative URLs, backslash-origin forms and login/platform loops are rejected. React Router navigation, rather than server-side token forwarding, uses the result.
- **Role handoff:** the frontend now matches the server's supported native roles and its admins-only HQ policy. Server authorization remains authoritative; no permission check was removed.

## Remediation validation update

The implementation owner added same-key/same-kind validation on retry, a transaction-time consent status check, a 20 MiB evidence acceptance/read limit, source and sealed-destination size checks around copying, and a bounded streaming read. This reviewer changed only the integrity test and this report.

Executed successfully after those changes:

```text
node --no-warnings test/evidence-integrity-flow.js
evidence-integrity flow: immutable bytes, retry metadata, size/read bounds, copy failures and race interleavings passed
```

The test creates a random throwaway SQLite database and localhost S3 stand-in. It sets explicit test-only credentials and never loads `.env`. Its expected CopyObject 503 case logs a provider error, then asserts no state advance and a successful recovery. The passing exit code is 0.

Coverage added by this reviewer:

- DR-01: MIME/extension changes and kind changes return 409; the persisted row is unchanged; identical retries retain the evidence ID.
- DR-02: oversized HEAD metadata rejects completion with 413; replacement after completion rejects finalization; replacement between source HEAD and CopyObject is caught by immutable destination HEAD; all rejected finalizations retain uploading status and staging references; a repaired valid-size retry succeeds.
- Bounded reads: SDK stand-in bodies with absent size, falsely small size, and oversized declared size exercise the real `storage.read()`. Oversized streams abort before consuming the full 40 MiB generator and destroy the body; oversized declared size reads no chunks; a valid body returns byte-identical output. Actual HTTP cannot reliably represent a falsely small length while also delivering extra bytes to the same body, so the dishonest metadata cases mock only the SDK response, not application read logic.
- Deterministic race: completion pauses inside HEAD after reading uploading status; finalization wins; resumed completion returns 409 without changing uploaded state.
- Deterministic race: a second file completes while a first file's copy is paused; finalization returns 503 instead of committing an unsealed new reference; retry seals both files.
- Consent race: twelve competing consent/finalize schedules permit either legitimate winner. Successful consent writes must precede the finalize event in the serialized audit log, and every subsequent new consent is refused. This is schedule stress plus an ordering invariant, not proof of every possible interleaving.

Residual limits: the unchanged native upload protocol does not provide a byte count that the server can bind into the signed PUT. A valid staging URL can still upload an oversized object before expiry, consuming storage bandwidth/capacity, although the application now refuses to accept/copy/read it past the checked bounds. Unreferenced failed copies/staging objects are not deleted by this patch. Bucket lifecycle/quota policy requires a separate operational change. No production large upload or memory exhaustion was attempted. The actual Cloudflare Durable Object transaction driver and R2 CopyObject behavior were not executed by this Node/SQLite/S3 stand-in test.

## Test coverage and remaining gaps

Inspected tests cover frozen bytes after staging overwrite, late completion, repeated finalization/completion, storage copy failure/retry, CSV prefix variants, known route parity, malicious callback rejection, role destinations and session loss. The existing integrity fixture passed locally during the DR-01 reproduction.

No statement here implies that all suites were run by this reviewer. The release owner must record the final complete unit/flow/browser/build results after remediation. The validation update closes the changed-MIME, replaced-object, bounded-read and two deterministic finalization/completion gaps. It does not exhaust concurrent presign/finalize schedules or execute the real Cloudflare transaction driver. Real R2 permissions and CopyObject interoperability still need a deployment-compatible check or a clearly recorded operational assumption; localhost S3 tests are not that proof.

## Blast radius and call graph

| Function/change | Direct production call sites found | Scope |
| --- | ---: | --- |
| `prepareSealedEvidence()` | 1 | Volunteer finalize endpoint |
| `copyObject()` | 1 | Evidence preparation |
| `presignPut()` | 1 | Volunteer evidence presign endpoint |
| `ownSubmission()` | 3 | Finalize, consent, evidence presign |
| Server `csvCell()` | 2 export builders | General HQ CSV and imported-ID CSV |
| Browser `csvCell()` | 1 export builder | Volunteer CSV download |
| API cache middleware | Every Express route response | Broad HTTP header effect; public overrides reviewed |

Critical flow: authenticated volunteer → owned submission → storage snapshot/copy → serialized database transaction → processing status → AI worker reads stored key → reviewer/donor reads the same key. Server-side keys are the trust boundary preventing a previous staging URL from altering reviewed evidence.

## Historical context

`git blame HEAD` attributes initial finalize/presign/complete behavior to `d3bab240` (2026-10-08). The ownership isolation was strengthened by `3b5f1322` (2026-10-23). Commit `976d127e` (2026-11-05) added the post-finalization presign refusal and same-submission UUID retry lookup, expressly to stop overwriting reviewed evidence and cross-submission UUID reuse. The current patch retains these checks and adds atomic checks around them. The removed local CSV helper also already guarded the immediate formula prefixes; the replacement broadens that protection rather than removing it. No removal of a historical authorization fix was found in the reviewed diff.

## Recommendations

1. DR-01 and DR-02 application acceptance/read fixes now have passing targeted regression tests; retain those tests in CI.
2. Preserve the copy-outside-transaction behavior. Consider exercising additional schedules against the Cloudflare transaction driver as follow-up provider-specific coverage.
3. Complete the final release test matrix and dependency review; record any external account/configuration assumptions separately.
4. Deploy only the explicitly authorized `saakshi` Worker after the release owner's checks. This review did not deploy or change any live resource.

## Methodology and limits

Used Trail of Bits differential-review guidance: baseline/current comparison, git log/blame for removed validation, explicit attacker model, source-to-storage call tracing, caller counts, test inspection and a local runtime reproduction. The strategy was surgical around the high-risk patch, with one-hop consumers traced through database transaction serialization, HQ auth, worker reads and evidence delivery. No `.env` was read, no live security attack was performed, and no APK source/build was changed. Confidence is high in DR-01's runtime result, medium-high in DR-02's source trace, and moderate for absence of other issues within this limited review.
