---
title: "Roadmap for the remaining repositories"
description: "Roadmap for the remaining repositories"
---

# Roadmap for the remaining repositories

## Where we are

| # | Case | Track | Difficulty | Source estimate | Status |
|---|---|---|---|---:|---|
| c1 | Noyyal Knits: Thirteen Saturdays | Finance | 2 / 5 | 5 dev-days | **published pilot** |
| c2 | Tejas Pay: The 0.65% Line | Finance | 3 / 5 | 6 dev-days | not started |
| c3 | Mazhai Cover: Priced by the Hour | Finance | 3 / 5 | 7 dev-days | not started |
| c4 | GallaPe × Vasudha: The Festive Book | Finance | 4 / 5 | 7 dev-days | not started |
| c5 | Tarang Credit Risk Fund: Twenty Days | Finance | 5 / 5 | 9 dev-days | not started |
| m1 | Kaveri Skincare: Last Touch, False Credit | Marketing | 5 / 5 | ~9 engineering-days | not started |
| m2 | Dhoom Snacks: The Shrinking Rupee | Marketing | 4 / 5 | ~7 engineering-days | not started |
| m3 | Rasoi Express: Offer Roulette | Marketing | 4 / 5 | ~6 engineering-days | **published pilot** |
| m4 | Ezhil Learn: The Quiet Exit | Marketing | 3 / 5 | ~5 engineering-days | not started |
| m5 | Veera Footwear: Borrowed Audiences | Marketing | 3 / 5 | ~5 engineering-days | not started |

The source estimates for Finance are the casebook's dev-days. The Marketing
figures are engineering estimates, because the Marketing casebook does not give
dev-days.

Five additional repositories were discussed earlier but are **not defined**.
They are listed at the end; do not publish placeholders as if they were approved
cases.

## Build order

### Phase 0 — extract shared infrastructure (before case 2)

Move the pieces that already work into a small shared package:

- `sandbox` (bubblewrap/Docker, fail-closed, hidden-data separation);
- `normalise` + calibration YAML + scorecard JSON;
- submission schema/hash/manifest writer;
- hidden-test runner and reference-repo overlay;
- issue/label/repo publishing manifests;
- CI templates and the known-defects job pattern.

Do not build a generic framework beyond this. The next cases differ in their
execution model (API, policy runner, Monte Carlo), so the shared layer stops at
intake, scoring primitives, sandboxing and publishing.

### Phase 1 — two low-risk Marketing cases in parallel

**Ezhil Learn — The Quiet Exit (3/5).** Churn risk plus a four-week contact
plan. Reuses Rasoi's targeting/assignment pattern, but the outcome is revenue
retained per rupee spent and the constraints are contact frequency, a ₹30 lakh
budget and opt-outs. Adds churn labels and offer-acceptance behaviour.

**Veera Footwear — Borrowed Audiences (3/5).** Pick 15 creators under a ₹40 lakh
budget with audience overlap, fake-follower flags and a regional-language
constraint. Adds submodular coverage and an audit classifier; no time-series
simulation. A good parallel build with Ezhil because the infrastructure overlap
is small.

### Phase 2 — Tejas Pay (Finance, 3/5)

Six dev-days by the casebook. This is the first case where the engine calls
team code, so it adds the API harness, latency measurement, point-in-time
checks and canary rows. Build it immediately after the shared sandbox; it
unlocks the execution machinery for GallaPe and Tarang.

### Phase 3 — Dhoom Snacks (Marketing, 4/5)

Response curves with saturation and adstock, a constrained weekly plan, and a
week-4 re-plan. Reuses the optimiser from Rasoi but adds a time-series response
model and a simulator that returns sales. The hidden re-plan is the distinctive
piece: release weeks 1–4 only at the halfway point.

### Phase 4 — GallaPe × Vasudha (Finance, 4/5)

The largest dataset and the first correlated-default Monte Carlo scorer. Builds
on Tejas's API harness and adds a vectorised portfolio simulator, a fairness
permutation test and recomputation of submitted PDs. Start the 7-million-row
panel memory test early; it is the main laptop risk.

### Phase 5 — Mazhai Cover (Finance, 3/5)

Parametric pricing over 10,000 hidden seasons. Reuses the Monte Carlo pieces
from GallaPe and adds precomputed event sets, a demand/take-up model and a QC
probe. The compute budget (under 90 seconds per submission) is the main design
constraint; precompute per-zone arrays.

### Phase 6 — Kaveri Skincare (Marketing, 5/5)

Causal attribution with a geo holdout, channel-level credit with 90% ranges,
and a budget simulator. Hardest Marketing case. Needs a credible synthetic
exposure/purchase path, a geo experiment and a hidden true effect. Do not start
until the simpler Marketing cases have been play-tested.

### Phase 7 — Tarang Credit Risk Fund (Finance, 5/5)

The policy runs inside the simulator, so the generator, scorer and runner must
agree exactly. Start the simulator design in parallel with Phase 0 even though
it ships last. Adds the JSON-lines policy runner, determinism checks, per-call
time limits and the segregation decision. Plan for a student play-test at least
two weeks before the event.

## Dependencies

```
shared engine (Phase 0)
 ├─ Tejas (API, latency, canaries)
 │   └─ GallaPe (Monte Carlo, fairness, recomputation)
 │       └─ Mazhai (event sets, demand, stress)
 ├─ Ezhil (churn, contact plan)
 ├─ Veera (overlap, audit, selection)
 │   └─ Dhoom (response curves, re-plan)
 │       └─ Kaveri (causal geo holdout)
 └─ Tarang (policy runner, determinism) — start simulator early
```

## Parallelisation

- Two engineers can run Ezhil and Veera concurrently once Phase 0 is stable.
- Tejas and Dhoom can run in parallel: different execution models and datasets.
- GallaPe and Mazhai share Monte Carlo primitives; sequence them to avoid
  duplicating the simulator.
- Tarang's simulator is the long pole; assign it to one engineer from week 1
  while the other cases are built.
- Marketing cases are independent of Finance cases except for the shared
  sandbox/scoring layer.

## Main risks and early tests

| Case | Risk | Early test |
|---|---|---|
| Tejas | Label maturity and leakage; latency noise | Build the 31 July extract and prove the reference PR-AUC is 0.55–0.65, not 0.9; pin CPU affinity for latency |
| GallaPe | 7M-row panel on 8 GB; NTC fairness | Load with column projection and categoricals; verify the NTC effect is recoverable from the vintage subset |
| Mazhai | 10,000 seasons × 15 gauges × 2,208 hours | Precompute arrays; prove the scorer is under 90 seconds |
| Tarang | The simulator decides the judgment call | Calibrate segregation to ±10 bps; check that "borrow max" gates on ≥10% of paths and "sell all" scores below baseline |
| Kaveri | Causal identification with hidden truth | Build the geo holdout first; verify a naive last-touch model scores badly and an experiment-based model scores well |
| Dhoom | Adstock/diminishing returns; re-plan | Calibrate the reference to beat a flat-spend plan; verify the 30% weekly change rule |
| Ezhil | Churn definition and offer acceptance | Simulate a hidden churn/acceptance process and check the reference beats blanket offers |
| Veera | Overlap and fake followers | Build the overlap table and a fake-follower audit with a precision/recall target |
| All | Hidden-data leakage; calibration drift; sandbox escape; fairness | Keep hidden paths separate, freeze anchors, run the sandbox with no network, review the protected-attribute rules |

## The five additional repositories

The current documents define ten detailed cases. The earlier discussion
mentioned fifteen repositories. Five remain undefined. These are **options for
new case designs, not approved content**:

1. **Carbon accounting with an internal carbon price.** An exporter must price
   its Scope 1–2 emissions into product decisions. Needs a synthetic activity
   dataset, an emissions-factor table and a hidden abatement-cost curve. The
   casebook considered and dropped ESG unless it is tied to a price; this is the
   version that could be graded.
2. **M&A screening and valuation.** A consultancy screens acquisition targets
   under a valuation model. The casebook dropped valuation because assumptions
   are hard to grade fairly in eight hours; a narrow version with a fixed model
   and a hidden synergy distribution would need a careful rubric.
3. **Supply-chain finance / reverse factoring.** A supplier chooses between
   early payment, a bank line and a buyer-backed programme. Reuses the Noyyal
   cash-flow engine; adds a discount-rate and counterparty-risk simulator.
4. **Insurance claims triage.** An insurer routes claims to auto-approval,
   manual review or investigation under a cost and false-positive budget.
   Reuses Tejas's cost-sensitive policy harness.
5. **Subscription pricing and packaging.** A SaaS company chooses tiers and a
   price increase under churn and expansion. Needs a hidden demand model; close
   to Rasoi/Ezhil but with a different decision surface.

Each would need a casebook-quality brief, a synthetic generator, a hidden
simulator, a reference solution, calibration and a play-test before it can be
called a DOOMFORGE case. Do not fill the five slots with shallow placeholders to
reach fifteen.

## What to do next, concretely

1. Extract Phase 0 shared code; do not change the two published pilots' APIs.
2. Build Ezhil and Veera; play-test both with two student teams.
3. Build Tejas; validate the API/sandbox/latency path end to end.
4. Build Dhoom; validate the re-plan release and the constrained optimiser.
5. Build GallaPe and Mazhai; validate memory and compute on the reference
   laptop.
6. Build Kaveri and Tarang; give Tarang the longest calibration runway.
7. Decide the five undefined cases only after the ten documented cases are
   play-tested. A smaller, well-tested set is better than fifteen shallow repos.
