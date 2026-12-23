---
title: "Private answer key — do not publish"
description: "Private answer key — do not publish"
---

# Private answer key — do not publish

This file is organizer-only. It names the hidden data, the reference solutions
and the scoring anchors. Never copy it into a public repository, a branch, a
release, a CI artifact or a screenshot.

## Hidden data

| Case | Path | What it contains |
|---|---|---|
| Noyyal | `hidden/noyyal/actual_daily.csv` | Realised daily flows for 3 Aug–1 Nov 2026, by category |
| Noyyal | `hidden/noyyal/actual_weekly.csv` | 13 weekly inflows/outflows, net and closing |
| Noyyal | `hidden/noyyal/wages_by_week.csv` | Friday wage amounts for the simulator check |
| Noyyal | `hidden/noyyal/opening_position.json` | Cash ₹11.6 crore, CC ₹58.5 crore |
| Noyyal | `hidden/noyyal/sister/origin_*/` | Amaravathi Garments at 31 May and 31 Jul 2026, with the next 13 weeks |
| Rasoi | `hidden/rasoi/true_response.parquet` | Per-customer λ0, λ10, λ20, AOV, costs, incremental profits |

Generators: `doomforge/noyyal/generator.py` (seeds 20260301 and 77123) and
`doomforge/rasoi/generator.py` (seed 20260901). Re-running a generator changes
the public and hidden sets; recalibrate and rebuild references afterwards.

## Noyyal anchors

| Metric | Floor | Starter | Reference |
|---|---:|---:|---:|
| Inflow WAPE | 1.0000 | 0.4326 | 0.1999 |
| Outflow WAPE | 1.0000 | 0.3757 | 0.0142 |
| Pinball (₹) | 120,265,585.7 | 45,386,770.5 | 16,256,956.3 |
| Treasury cost (₹) | 78,100,000 | 14,898,000 | 10,795,000 |
| Sister inflow WAPE | 1.0 | 0.4172 | 0.2436 |

The floor forecast is a zero-flow, flat-opening forecast; the floor buffer is a
zero target. The starter is the shipped seasonal naive with a ₹5 crore flat
target and a 100% single-tenor hedge. The reference is the invoice-level model,
an ₹11 crore buffer selected by a 2025–2026 grid backtest with a ₹1 crore CC
headroom rule, and a 60% layered hedge.

Noyyal trap counts in the public ledger: 0.4% content duplicates after Feb 2025;
1.5% blank-currency export receipts; all EUR receipts Jan–Mar 2024 mis-rated at
USD; September 2024 power bills removed; a ₹7.5 crore March 2025 capex; the ERP
expected date equals the due date; Harrowgate's lateness drifts from 2 to 18
days and continues to 24 in the hidden window. The hidden generator's daily
flows are the source of truth; do not regenerate one side without the other.

## Rasoi anchors

| Metric | Floor (blanket 20%) | Starter | Reference |
|---|---:|---:|---:|
| True extra profit (₹) | −5,240,000 | −373,072 | +1,194,924 |
| Uplift MAE | 0.6609 | 0.5401 | 0.3686 |
| True spend (₹) | 13,010,000 (over budget) | 4,170,769 | 2,267,155 |
| Customers offered | ~188,000 | 50,000 | 55,993 |

The oracle (perfect per-customer arm choice) is about ₹20.4 lakh; the reference
captures about 59%. The starter's true extra profit is slightly negative despite
its claimed −₹41.5 lakh because the true discount spend is lower than its buggy
claim. The reference's true profit is ₹11.95 lakh against a claimed ₹16.5 lakh;
the memo rubric asks teams to reconcile that optimism.

Rasoi hidden columns: `lambda0, aov, lift10, lift20, p_order0/10/20, cost10/20,
inc_profit10/20`. The true model includes a negative 20% lift for the
deal-trained segment (~30% of the high-discount, long-tenure, high-sensitivity
group). A model that cannot predict a negative lift is structurally wrong.

## Reference solutions

- Noyyal: `doomforge/noyyal/reference.py` (invoice receipts, buyer lateness,
  bonus calendar, reciprocal buffer backtest, layered hedge) and
  `reference_sources/noyyal/` (the patched public modules).
- Rasoi: `doomforge/rasoi/reference.py` (control Poisson + residual lift models,
  first-order cost, budget-constrained selection) and
  `reference_sources/rasoi/` (the patched public modules).
- The reference repos can be rebuilt with
  `scripts/build_reference_repos.py --force`; the strong Rasoi submission is
  reproducible through its `make submit` (uplift path). The strong Noyyal
  submission is built by the factory reference, because the public CLI's
  invoice-level model is intentionally a participant task.

## Rubric notes

**Noyyal memo (20).** Four items × 0–3, plus defence. Reward a buffer trade-off
stated in rupees with a shortfall probability, a hedge ratio consistent with the
team's own receipt-timing quantiles, a concrete Harrowgate action (insurance,
factoring, buyer terms), and a numbered ask for the December bank review. Both
a 50–60% layered hedge and an 85–100% P50 hedge can score full marks if priced.

**Rasoi memo (20).** Four items: evidence that the model predicts incremental
orders, the money (spend, profit, profit per rupee), who is left out and why,
and the first-30-day test plus the risk if the model is 20% wrong. A blanket
coupon, a propensity target, or a plan without opt-out reasoning loses the
relevant item.

**Human code review (Noyyal 2, defence 10).** Look for a clean point-in-time
forecast, a reproducible buffer rule, and tests that encode the traps. Do not
reward a hard-coded 13-row answer or a deleted test.

## Anti-gaming checks

- Noyyal: sister-company run at two origins; clean-room rebuild; no 13-row
  numeric literals; hidden IDs disjoint.
- Rasoi: canary-like check on uplift MAE below 0.05; true spend recomputed from
  hidden response; opt-out check; clean-room rebuild; no hidden-path reads.
- Both: sandbox logs network attempts and out-of-scope writes. A disqualification
  needs two organisers and a hearing (casebook rule).

## Things not to say

- Do not claim the memo/demo were scored; they were not.
- Do not claim the eight remaining cases are built.
- Do not claim the five extra repositories are approved.
- Do not claim Docker was tested; it was not available. Bubblewrap was tested.
- Do not publish the anchors, hidden paths or reference code.
