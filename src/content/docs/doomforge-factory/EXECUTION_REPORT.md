---
title: "Execution report — DOOMFORGE 2026 pilots"
description: "Execution report — DOOMFORGE 2026 pilots"
---

# Execution report — DOOMFORGE 2026 pilots

**Date:** 1 November 2026
**Scope:** two pilot repositories, private evaluation, organizer workspace,
documentation. Nothing in this report is a promise of future work.

## Published

| Repository | URL | Issues | Visibility |
|---|---|---:|---|
| Noyyal Knits treasury | https://github.com/180DC-VIT-CHENNAI/noyyal-treasury | 8 | public |
| Rasoi Express offer roulette | https://github.com/180DC-VIT-CHENNAI/rasoi-offer-roulette | 7 | public |

The private factory is the working directory containing this report. It is not
published with the pilots.

Latest commits at the time of writing:

- Noyyal: `8997e46` (starter, data, issues, CI, T+1 test alignment).
- Rasoi: `a5bbb49` (starter, data, issues, CI, uplift CLI path, budget correction, sample).

## Noyyal Knits

**Built.** 13,916-row bank ledger; 364 open invoices; 3,896 paid invoices; 534
open or delivered-unpaid POs; 174 payroll weeks; 83 GST claims; 1,218 FX days;
1,371 calendar days. A 13-week hidden window from 3 August to 1 November 2026,
plus a sister company at two as-of dates. A starter with typed loaders, a
seasonal baseline, a flat buffer, a 100% hedge, FastAPI/Streamlit shells, 13
visible tests and eight curated issues. A private invoice-level reference, a
corrected simulator, a hidden pytest suite and a scorer.

**Intended weaknesses.** FX conversion uses the 3-month forward and divides on
the EUR path; ledger cleaning is unimplemented; the festival calendar, invoice
receipts, buffer policy and hedge book are stubs; the simulator accrues
actual/360 and credits liquid redemptions T+0; the API and dashboard are shells.

**Verification.**

| Check | Starter | Reference |
|---|---:|---:|
| Visible tests | 8 pass / 5 fail | 13 pass / 0 fail |
| Hidden tests | 8 / 24 | 24 / 24 |
| Inflow WAPE | 0.4326 | 0.1999 |
| Outflow WAPE | 0.3757 | 0.0142 |
| Pinball (closing fan) | ₹4.54 crore | ₹1.63 crore |
| 80% coverage | 0.923 | 0.769 |
| 13-week treasury cost | ₹1.49 crore | ₹1.08 crore |
| Friday shortfall days | 1 | 0 |
| Max CC | ₹65.1 crore (over limit) | ₹59.1 crore |
| Sister inflow WAPE | 0.4172 | 0.2436 |
| Automated score | 37.9 / 76 | 76 / 76 |

The starter's single shortfall and CC breach are the intended financial
consequence of the thin buffer. The reference's buffer is ₹11 crore, selected
by backtesting with a ₹1 crore CC headroom rule.

## Rasoi Express

**Built.** 200,000 customers; 2,082,718 order rows over 180 days; a 40,000
customer randomised 1:1:1 trial (control, 10%, 20%); a propensity baseline that
targets the highest order probability; the uplift and optimizer stubs; the
budget and first-order-discount bugs; FastAPI/Streamlit shells; 15 visible tests
and seven curated issues. A private residual uplift reference, a true-response
simulator and a scorer.

**Intended weaknesses.** The baseline predicts who orders, not incremental
orders; `expected_discount_cost` ignores `P(order)`; `incremental_profit`
charges the discount on every order; the optimizer and uplift model are stubs;
the API and dashboard are shells.

**Verification.**

| Check | Starter | Reference |
|---|---:|---:|
| Visible tests | 12 pass / 3 fail | 15 pass / 0 fail |
| Hidden tests | 9 / 16 | 16 / 16 |
| True extra profit | −₹3.73 lakh | +₹11.95 lakh |
| True discount spend | ₹41.71 lakh | ₹22.67 lakh |
| Uplift MAE | 0.5401 | 0.3686 |
| Customers offered | 50,000 (all 20%) | 55,993 (47,085 × 10%, 8,908 × 20%) |
| Automated score | 34.0 / 70 | 70 / 70 |

The oracle (choose the best arm per customer with perfect knowledge) is about
₹20.4 lakh, so the reference captures roughly 59% of the achievable profit. The
blanket 20% policy loses about ₹52.4 lakh and spends ₹1.30 crore, above the
budget. Those are the floor anchors.

## Fresh-clone participant journey

Two clean clones of the published repositories were checked on 1 November
2026, using only the committed files and the shared Python environment:

| Step | Noyyal | Rasoi |
|---|---|---|
| Clone | 2 MB | 46 MB |
| Starter `submit` | 13 forecast rows, valid submission | 200,000 plan rows, valid submission |
| Starter visible tests | 8 pass / 5 fail (the documented defects) | 12 pass / 3 fail (the documented defects) |
| Representative fix | FX spot/EUR fix → `test_fx.py` 2 pass | budget `P(order)` fix → `test_budget.py` 1 pass |
| Submission artifacts | forecast, buffer, hedge, manifest | predictions, plan, portfolio, manifest |

This is an automated fresh-clone check, not a human eight-hour play-test. It
proves the committed repository installs, loads the public data, runs the
starter, reproduces the weaknesses and accepts a real improvement. It does not
prove the timing or difficulty of the full eight-hour experience.

## What is honestly not finished

- The 20 memo points and 10 demo points are rubric-ready but not scored for the
  pilots. No LLM rubric pass or human moderation has been run.
- The eight remaining documented cases are not built.
- The five additional repositories are not defined; the roadmap lists options,
  not approved cases.
- The Docker sandbox command is implemented but was not executed because Docker
  is not installed on this machine. Bubblewrap is installed and was used for the
  hidden tests and the sister-company re-runs.
- No play-test with real student teams has happened. The starter and reference
  are verified by automation, not by an eight-hour human trial.
- The reference solutions do not include memos or slide decks. The automated
  scores do not depend on them.
- The private factory is published at https://github.com/180DC-VIT-CHENNAI/doomforge-factory
  (private). `build/` and `reference_repos/` are git-ignored; they contain hidden
  data and duplicate the public data.

## Deviations from the source casebooks

These are deliberate, documented interpretations, not silent changes.

**Noyyal counts.** The casebook's 212 open invoices and ~41,000 ledger rows are
not simultaneously consistent with ₹418 crore of revenue, $95k median invoices,
60–90 day terms and a 14-buyer book. The public book uses 364 open invoices,
534 open/delivered-unpaid POs, 13,916 ledger rows and a smaller invoice size so
that annual export revenue is near ₹400 crore. The data dictionary lists the
actual counts. The hidden set and the reference use the same book.

**Noyyal target semantics.** The casebook's literal rule ("draw CC for the gap
to the target") makes the buffer decision degenerate because the policy resets
cash to the target every day. The pilots use the target as a sweep threshold:
cash above it goes to the liquid fund; CC is drawn only to keep the account
non-negative; the Friday check uses cash plus undrawn CC. This is published in
`docs/SCORING.md` and is the only interpretation under which the buffer has the
intended U-curve.

**Noyyal opening position.** Current account ₹11.6 crore, CC drawn ₹58.5 crore,
limit ₹60 crore. The thin ₹1.5 crore headroom is what makes the Friday check
bite; the casebook's "within ₹40 lakh of the limit" is the same story.

**Noyyal calendar.** The public calendar runs to 31 December 2026 so the 2026
Diwali (8 November) is visible; the bonus is paid on 30 October.

**Rasoi trial design.** The case says a random 20% of customers got offers. The
public trial is that 20% cohort, randomised 1:1:1 into control, 10% and 20%. The
control third is a deliberate holdout for identification. Without it, there is
no fair counterfactual. The README and data dictionary say so.

**Marketing rubric.** The Marketing pilot uses the Marketing casebook's
60/20/10/10 distribution. It does not reuse the Finance 76-point structure.

**Rasoi budget.** ₹80 lakh is ₹8,000,000, not ₹80,000,000. The first calibration
used the wrong scale; it was corrected before publication and the anchors were
refrozen. The cap does not bind at the reference (₹22.7 lakh spent). It does
bind for blanket 20% (₹1.30 crore, gated to zero profit points). The case is
about selection, not about exhausting the budget.

**Rasoi model optimism.** The reference's claimed expected profit is ₹16.5 lakh
against a true ₹11.95 lakh (about 38% optimistic). The memo rubric asks teams to
show this gap; the scorer uses the true value, not the claim.

## Reproduce the verification

```bash
cd doomforge-factory
PYTHONPATH=. python scripts/build_reference_repos.py --force
PYTHONPATH=. python -m doomforge.noyyal.reference \
  --data ../noyyal-treasury/data/public --out build/noyyal/reference
cd reference_repos/rasoi && make PYTHON=../../../.venv/bin/python submit && cd ../..
PYTHONPATH=. python scripts/verify_pilots.py
```

The report is written to `build/verification_report.json`. The visible-test
counts, hidden-test counts, submission hashes, scorer points and sister WAPE in
this document come from that run.

## Coordinates

- Noyyal public repo: https://github.com/180DC-VIT-CHENNAI/noyyal-treasury
- Rasoi public repo: https://github.com/180DC-VIT-CHENNAI/rasoi-offer-roulette
- GitHub organisation: https://github.com/180DC-VIT-CHENNAI
- Event: DOOMFORGE 2026, 10 December 2026, 180 Degrees Consulting, VIT Chennai.
