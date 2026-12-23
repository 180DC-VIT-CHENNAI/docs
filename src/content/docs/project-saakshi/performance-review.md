---
title: "Mobile and performance follow-up"
description: "Mobile and performance follow-up"
---

# Mobile and performance follow-up

Measured 11 November 2026 against local production HTML, using headless Edge at 315 x 740, device scale 2, CPU throttling 4x, 150 ms network latency and 1.6 Mbps download throughput. No production registrations or emails were sent.

## Results

| Check | Before | After |
| --- | --- | --- |
| Public-page horizontal overflow | None on home, NGO, donor or registration | None |
| Public-page CLS | 0 on all four pages | 0 on all four pages |
| DOM elements | 106-122 | 106-122 |
| Maximum DOM depth | 7-9 | 7-9 |
| Post-GC heap after each four-page navigation cycle | 881,748 bytes, flat across three cycles | 881,756 bytes, flat across three cycles |
| Post-GC event listeners / documents | 1 / 1 throughout | 1 / 1 throughout |
| Uncaught page errors | None | None |

Registration document load was 779 ms before and 1,032 ms after in these individual runs. This variation is not evidence of a speed improvement or regression. The reported five-second delay was not reproduced. These are local document-load measurements, not production submission latency.

## Changes and verification

- Kept the HQ sidebar and topbar outside the loading boundary for lazy child pages. An isolated browser regression test using the actual AppLayout confirms both remain visible while the child route suspends and that the child resolves successfully. Previously the outer boundary could replace the entire layout.
- Added registration progress feedback after 2.5 seconds and a 30-second request deadline, while blocking duplicate submissions. A timeout explicitly advises checking the inbox before retrying because cancellation cannot undo a server-side submission.
- Tested slow validation responses, duplicate submits, successful retry and navigation, network failure, and the request deadline using intercepted local API responses. All passed. The deadline test shortens only the timer in the browser harness.
- Shortened homepage and NGO introductions and role summaries. Registration approval details remain available in an expandable explanation.
- HQ type checking, its four existing tests, production build and Worker bundle dry run passed.

## Limits

These results do not establish a leak in signed-in HQ pages or the absence of one under every workload. The public-page memory measurements stayed flat; changing their DOM structure without a measured defect is unnecessary. The HQ loading test isolates routing and does not represent a real authenticated account or production API load. No `UNSUPPORTED_OS` error appeared in this run; its origin remains unconfirmed. Real iOS viewport behavior was not measured by the Edge test.

## Reproduce

The browser scripts require Playwright and installed Microsoft Edge. If Playwright is outside the repository, set `SAAKSHI_PLAYWRIGHT_MODULE` to its module directory.

```text
node scripts/performance-check.cjs after
node scripts/hq-layout-check.cjs
```

Browser reports are written to `tmp/performance`. The scripts use a temporary local HTTP server and close the browser and server on completion. The public-page script intercepts registration submissions; it never calls the live registration endpoint.
