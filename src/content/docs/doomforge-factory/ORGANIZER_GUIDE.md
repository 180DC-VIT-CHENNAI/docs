---
title: "Organizer guide"
description: "Organizer guide"
---

# Organizer guide

Two pilots are live. They are not templates: each is a working but deliberately
imperfect application with a business decision, a synthetic dataset, a hidden
evaluator, a reference solution and a curated set of GitHub issues.

## What each pilot is

### Noyyal Knits — Thirteen Saturdays (Finance, difficulty 2)

A Tiruppur knitwear exporter nearly misses payroll while a large current-account
balance earns nothing. The team must produce a 13-week cash forecast, a weekly
minimum-cash target for the treasury desk, and a forward-hedge recommendation.

**Why this case.** The Finance casebook recommends it as the first build for the
shared judging engine: the data is small, the scorer is file-based, and the
whole engine (manifest, normalisation, hidden tests, clean-room rebuild,
leaderboard) can be exercised without a live service.

**What is implemented.** Typed loaders, a seasonal-naive baseline, a valid
baseline submission, the invoice-level forecasting stubs, the treasury
simulator with two documented bugs, the buffer and hedge stubs, FastAPI and
Streamlit shells, visible tests, hidden tests, a sister company and a full
scorer with calibration anchors.

**What participants do.** Fix the FX conversion, clean the ledger, build the
invoice-level forecast (including buyer lateness and the moving Diwali bonus),
choose a buffer target that survives the Friday check, correct the simulator,
finish the hedge book and API. Eight issues; see the public `issues/` folder.

**What a strong solution looks like.** Inflow WAPE around 0.20 versus 0.43 for
the starter; outflow WAPE around 0.01 versus 0.38; coverage around 0.77; 13-week
treasury cost around ₹1.08 crore versus ₹1.49 crore for the starter, with no
Friday shortfall and no CC breach.

### Rasoi Express — Offer Roulette (Marketing, difficulty 4)

A food-delivery CRM must choose no coupon, 10% off or 20% off for 200,000
customers under an ₹80 lakh discount budget. A randomized 20% trial gives a
fair counterfactual.

**Why this case.** It has the cleanest objectively scorable hidden simulator of
the five Marketing cases: per-customer uplift, a first-order discount cost, a
shared budget and an opt-out rule. It is also a genuinely different skill from
the Finance case (causal/heterogeneous treatment effects, not forecasting).

**What is implemented.** 200,000 customers, 2.08 million order rows, a 40,000
customer 1:1:1 trial, a propensity baseline that targets the wrong customers,
the uplift and optimizer stubs, the budget and first-order-discount bugs, the
API/dashboard shells, visible and hidden tests, a private reference solution
and a scorer with a true-response simulator.

**What participants do.** Build an uplift model, price the first-order
discount, fix the budget arithmetic, optimize the portfolio under the shared
budget, and defend who is left out. Seven issues.

**What a strong solution looks like.** True extra profit around +₹11.9 lakh
versus −₹3.7 lakh for the starter and −₹52.4 lakh for a blanket 20% offer;
uplift MAE around 0.369 versus 0.540; spend ₹22.7 lakh, under the ₹80 lakh cap.

## How participants interact with GitHub

1. They receive the public repository URL and the event brief. The original
   casebook is not required to start; the README and data dictionary are enough.
2. They read the issues, pick one, and open a branch (`feat/issue-03-...`).
3. They run `make test lint typecheck`, add tests, and open a PR using the
   template. The PR must show a before/after number or a failing test now
   passing.
4. The starter CI is green except for a clearly labelled "known defects" job,
   which fails on the three or five documented defects. Fixing a defect turns
   that job green.
5. At the deadline they tag `final` and submit the files listed in the README.
   The engine reruns `make submit` in a clean, network-disabled container.

The contribution workflow is deliberately ordinary: issues, forks or branches,
small PRs, tests and a review. The judges read the diff; trivial PR spam is not
rewarded.

## How submissions are evaluated

### Finance (Noyyal)

100 points: core accuracy 25, financial outcome 25, robustness 10, engineering
15, business judgment 20, reproducibility 5. 76 points are automated; 14 are
semi-automated (memo and docs); 10 are human (code review and defence). The
engine uses the casebook's `normalise(floor, base, reference)` function; matching
the baseline earns 40% of a category.

### Marketing (Rasoi)

100 points: hidden extra profit 40, hidden uplift accuracy 20, memo 20,
reproducibility 10, demo 10. Do **not** reuse the Finance 76-point structure
here; the Marketing casebook deliberately has a different distribution. The
hidden 60 is automated; the memo and demo are human.

### What the engine does

- validates the submission schema and all customer/week rows;
- runs the hidden scorer on data the team never saw;
- reruns `make submit` in a sandbox and compares hashes;
- runs a hidden pytest suite for the engineering contribution;
- for Noyyal, reruns the team's code on a sister company at two as-of dates;
- writes a JSON scorecard with raw metrics, points, gates, flags and tie-breaks.

The memo and defence are not automated. The memo rubric is in each public
`docs/SCORING.md` and in the private answer key. The LLM-draft/human-decide
design from the Finance casebook is documented but not built; for a pilot of
this size a human reading two pages is cheaper and more reliable.

## What is finished

- Both public repos published, with README, data dictionary, scoring, issues,
  templates, CI, licence and sample submissions.
- Both private reference solutions and hidden evaluators working.
- Sandboxed hidden tests (bubblewrap locally; Docker runner implemented).
- Calibration anchors frozen from actual floor/baseline/reference runs.
- Full pilot verification: visible tests, hidden tests, submit, scoring,
  sister robustness.
- Organizer scripts for rebuilding references, verifying and publishing.

## What is not finished

- The memo and demo points are rubric-ready but not scored for the pilots.
- Eight documented cases remain; five additional repositories are not defined.
- The Docker sandbox path is implemented but not exercised in this environment
  (Docker is not installed; bubblewrap was used).
- No play-test with real student teams yet.
- The two pilots have no release tag or leaderboard UI; the scorer writes JSON.

## What can be reused

- `doomforge.sandbox` for isolated execution.
- `normalise()` and the calibration YAML pattern.
- The submission schema/hash/manifest writers.
- The hidden-test suite layout and the reference-repo overlay script.
- The issue/label/publish manifests and script.
- The data-dictionary/scoring/CONTRIBUTING templates.
- The case-manifest structure for the next eight cases.

Do not force the next cases into the same architecture. Tejas needs a low-latency
API harness, GallaPe needs a 7-million-row panel and a correlated-default
simulator, Mazhai needs precomputed event sets, and Tarang needs a policy runner
inside the simulator. Reuse the engine, not the application shape.

## How to demonstrate the pilots

See `docs/DEMO_GUIDE.md`. The short version: open each public README, run the
starter submission, show the documented failing tests, open one issue, then show
the private reference score and the business number that changes. Do not claim
memo/demo scores or the eight unbuilt cases.
