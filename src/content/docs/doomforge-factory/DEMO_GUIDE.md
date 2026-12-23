---
title: "Ten-minute demonstration"
description: "Ten-minute demonstration"
---

# Ten-minute demonstration

## Before the room

```bash
cd /path/to/DoomForge
source .venv/bin/activate
cd doomforge-factory
PYTHONPATH=. python scripts/verify_pilots.py   # optional; ~2 minutes
```

Have these tabs open:

- `https://github.com/180DC-VIT-CHENNAI/noyyal-treasury`
- `https://github.com/180DC-VIT-CHENNAI/rasoi-offer-roulette`
- the private factory's `docs/EXECUTION_REPORT.md`
- a terminal in `noyyal-treasury/` and one in `rasoi-offer-roulette/`

## 0:00 — The competition in one sentence

"Participants get an existing, imperfect system and one business decision. They
must understand it, fix it, and defend the number."

Do not start with the architecture. Start with the decision.

## 0:00–4:30 — Noyyal (Finance)

1. Open the README. Read the CFO's ask: forecast 13 weeks, set a minimum-cash
   target, recommend a hedge.
2. Run `make submit`. Open `submission/forecast.csv` and `buffer_plan.csv`.
   Point out that the starter produces valid files: it is not broken, it is
   wrong about the decision.
3. Run `make test`. Five failures, each labelled with an issue. Open ISSUE-01:
   the FX helper uses a forward and divides on EUR. This is the 30-minute
   on-ramp.
4. Open ISSUE-03: the real work, the invoice-level forecast, the moving Diwali
   bonus and buyer lateness.
5. Show the private reference score from `build/verification_report.json`:
   76/76 versus 37.9/76 for the starter. Read two numbers: inflow WAPE 0.20
   versus 0.43; treasury cost ₹1.08 crore versus ₹1.49 crore with one Friday
   shortfall and a CC breach.
6. Explain the hidden side in one sentence: the scorer reruns the team's code on
   a sister company and a hidden 13-week window; the team never sees either.

## 4:30–8:30 — Rasoi (Marketing)

1. Open the README. Read the CRM's ask: no coupon, 10% or 20% for 200,000
   customers under ₹80 lakh.
2. Run `make submit`. Open `submission/portfolio.json`: the starter claims
   −₹41.5 lakh and offers 20% to 50,000 high-propensity customers. Point out the
   trap: it predicted who orders, not who orders because of the coupon.
3. Show the trial: control 1.712 orders, 10% 2.284, 20% 2.485. The effect is
   real, but a blanket 20% loses ₹52.4 lakh because the discount applies to
   people who would have ordered anyway.
4. Run `make test`. Three failures: uplift model, budget arithmetic, API.
5. Show the private reference score: 70/70 versus 34/70. True extra profit
   +₹11.95 lakh versus −₹3.73 lakh; uplift MAE 0.369 versus 0.540; spend ₹22.7
   lakh.
6. Open ISSUE-01. This is the core contribution: build an uplift model, then
   price the first-order discount and buy the offers with positive incremental
   margin.

## 8:30–10:00 — The GitHub experience and the engine

- Show the issue list and labels: 8 + 7 curated issues, each with context,
  acceptance tests, hints and a difficulty label. Not a generic "add tests"
  issue.
- Show the PR template: link the issue, show a before/after number, run tests,
  no hard-coding.
- Show the CI: a green job for the ordinary tests and a deliberately failing
  "known defects" job. Fixing a defect turns it green.
- Show the sandbox one-liner: `run_hidden_tests` with bubblewrap/Docker, no
  network, read-only repo, hidden data only in the scorer.
- Close with the honest status: two pilots are live and verified; eight
  documented cases and five undefined repositories remain.

## Likely questions

**Why these two cases?** The Finance casebook recommends Noyyal as the first
engine build; Rasoi has the cleanest objective hidden simulator in Marketing and
a genuinely different skill from forecasting.

**How do you stop hard-coding?** Hidden data, a sister company at two origins,
a clean-room rebuild, canary IDs, and a proposed-lift flag if the uplift error
is implausibly low.

**Why doesn't the Rasoi budget bind?** The cap disciplines blanket 20%; the
targeted optimum spends less. The case is about selection, not spending the
budget.

**What is not automated?** The memo and the five-minute defence. The pilot has
rubrics and templates, but no human scores yet.

**What is the next build?** Ezhil and Veera in parallel, then Tejas; see
`ROADMAP.md`. Tarang's simulator should start early.
