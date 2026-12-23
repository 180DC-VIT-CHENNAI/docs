---
title: "Reach model (the rules your code must implement)"
description: "Reach model (the rules your code must implement)"
---

# Reach model (the rules your code must implement)

These rules are fixed. The evaluator uses them to score every portfolio, so implement them exactly.
How you *choose* the 15 creators is up to you. Extra features are welcome.

## 1. Fake followers
- If a creator has a fake-follower check, their fake rate is `fake_follower_pct / 100`.
- If they have no check, assume a fake rate of **0.20** (the unchecked prior).
- A creator is **excluded** if their check's verdict is `fake` (whatever the percentage says),
  or if their fake rate is **0.40 or higher**.

## 2. Reach of one creator
```
genuine  = followers × (1 − fake rate)
reach_1  = genuine × min(1, 4 × engagement_rate) × PLATFORM_REACH[platform]
reach_n  = reach_1 × POST_MULTIPLIER[posts]
```
| Platform | PLATFORM_REACH |   | Posts | POST_MULTIPLIER |
|---|---|---|---|---|
| instagram | 1.00 | | 1 | 1.0 |
| youtube | 1.15 | | 2 | 1.6 |
| sharechat | 0.90 | | 3 | 1.9 |


## 3. Past campaigns (calibration)
If a creator has past campaign rows, multiply their reach by
`k = mean(unique_reach / reach_n for that row's platform and posts)`, clamped to **[0.5, 1.5]**.

## 4. Unique reach of a portfolio
Sort the selected creators by their reach (largest first, ties by `creator_id`). Walk the list;
each creator adds `reach × (1 − max overlap with any creator already counted)`.
Overlap between two creators is the same in both directions. Pairs not in `overlap.csv` have overlap 0.

## 5. Cost and hard rules
- Cost of a pick = the creator's price on that platform × posts. A creator can only be booked on a platform they have a price for.
- Exactly **15 different creators**, each with **1–3 posts**.
- Total cost **≤ ₹40,00,000**.
- No platform may take more than **50% of the actual total spend**.
- At least **3 regional-language** creators.
- No excluded (fake) creator.

## Public API (do not rename)
The evaluator imports these names. Add anything else you like around them.
`veera_audiences.load_dataset`, `SanitizationError`, `safe_cell`, `Dataset.overlap(a, b)`,
`reach.fake_rate`, `reach.is_excluded`, `reach.creator_reach`, `reach.unique_reach`,
`validation.validate`, `PortfolioOptimizer().select(dataset)`, `report.build_report`,
`report.write_portfolio_csv`, `voice.narrate`, and `models.Selection(creator_id, posts, platform)`.
`Dataset.creators` maps `creator_id` to a `Creator` with at least `creator_id`, `handle`, `followers`,
`engagement_rate`, `regional_language` and `prices` (platform → rupees per post), and `Dataset.fake_checks`
maps `creator_id` to a check with `fake_follower_pct` and `verdict`.
`Dataset.rejected` is a list of `(file_name, line_number, reason)` for every input row you refused.

## Input files
All files come from an outside agency and are untrusted input. A row that cannot be used safely
must be refused and recorded in `Dataset.rejected`; the rest of the file must still load.

| Column | Format |
|---|---|
| `creator_id` | `CR-` followed by digits, unique |
| `followers` | whole number, optionally with a `K` or `M` suffix |
| `engagement_rate` | fraction between 0 and 1, or a percentage such as `4.8%` |
| `regional_language` | yes/no, true/false or 1/0 |
| `price_<platform>` | rupees per post; empty if the creator is not on that platform |
| `overlap` | fraction between 0 and 1 |
| `fake_follower_pct` | percentage between 0 and 100; `verdict` is clean, suspicious or fake |

Reports and exports go to people outside the company: they must never contain personal contact
details, and exported CSV cells must be safe to open in a spreadsheet.
