---
title: "Runbook"
description: "Runbook"
---

# Runbook

## Prerequisites

- Python 3.11, `uv` or `pip`, `gh` authenticated to the `180DC-VIT-CHENNAI`
  organisation with `repo` and `workflow` scopes.
- `bubblewrap` (tested) or Docker (event default; not available on the current
  machine) for sandboxed participant code.
- The public repos checked out next to this factory:
  `../noyyal-treasury` and `../rasoi-offer-roulette`.

## Environment

```bash
cd /path/to/DoomForge
uv venv --python 3.11 .venv
uv pip install --python .venv/bin/python -e noyyal-treasury
uv pip install --python .venv/bin/python -e rasoi-offer-roulette
uv pip install --python .venv/bin/python -e doomforge-factory
```

The factory imports `noyyal` and `rasoi`, so both public packages must be
installed. `PYTHONPATH=.` from `doomforge-factory/` is required for the
`doomforge` package.

## Generate the data

```bash
cd doomforge-factory
PYTHONPATH=. python -m doomforge.noyyal.generator
PYTHONPATH=. python -m doomforge.rasoi.generator
```

Outputs:

- `build/noyyal/public/` — copy into `../noyyal-treasury/data/public/`;
- `hidden/noyyal/` — 13-week realised flows, sister company, calendar;
- `build/rasoi/public/` — copy into `../rasoi-offer-roulette/data/public/`;
- `hidden/rasoi/true_response.parquet` — true response curves.

The generators use fixed seeds. Re-running them overwrites the public data and
the hidden sets; freeze calibration afterwards.

## Rebuild the reference repos

```bash
PYTHONPATH=. python scripts/build_reference_repos.py --force
```

This copies each public repo into `reference_repos/<case>` and overlays the
files under `reference_sources/<case>`. The Rasoi reference Makefile submits
with `--model uplift`; the Noyyal reference submission is produced by
`doomforge/noyyal/reference.py`, not by the public CLI.

## Build the reference submissions

```bash
# Noyyal: invoice-level forecaster, calibrated buffer, layered hedge
PYTHONPATH=. python -m doomforge.noyyal.reference \
  --data ../noyyal-treasury/data/public --out build/noyyal/reference

# Rasoi: residual uplift model + constrained selection
PYTHONPATH=. python -m doomforge.rasoi.reference \
  --data ../rasoi-offer-roulette/data/public --out build/rasoi/reference

# Or reproduce the Rasoi reference through the team-facing CLI:
cd reference_repos/rasoi
make PYTHON=../../../.venv/bin/python submit
```

The Rasoi `make submit` and the factory reference should produce the same
`predictions.csv`, `plan.csv` and `portfolio.json` hashes.

## Score

```bash
# Noyyal
PYTHONPATH=. python -m doomforge.noyyal.scorer \
  --submission ../noyyal-treasury/submission \
  --hidden hidden/noyyal --calibration calibration/noyyal.yaml

# Rasoi
PYTHONPATH=. python -m doomforge.rasoi.scorer \
  --submission ../rasoi-offer-roulette/submission \
  --hidden hidden/rasoi/true_response.parquet \
  --calibration calibration/rasoi.yaml \
  --data ../rasoi-offer-roulette/data/public
```

The JSON scorecard contains `raw`, `points`, `gates`, `flags`, `tiebreak` and
`runtime_s`. A schema failure returns zero points for the affected categories
and a readable `problems` entry.

## Verify the participant journey

```bash
PYTHONPATH=. python scripts/verify_pilots.py
```

It runs visible tests on the starter and reference repos, sandboxed hidden
tests, both submissions, the sisters, and writes
`build/verification_report.json`.

Expected on the current pilots:

| Check | Starter | Reference |
|---|---|---|
| Noyyal visible | 8 pass / 5 fail | 13 pass |
| Noyyal hidden | 8 / 24 | 24 / 24 |
| Noyyal automated | 37.9 / 76 | 76 / 76 |
| Rasoi visible | 12 pass / 3 fail | 15 pass |
| Rasoi hidden | 9 / 16 | 16 / 16 |
| Rasoi automated | 34.0 / 70 | 70 / 70 |

## Publish / update GitHub

```bash
PYTHONPATH=. python scripts/publish_repos.py --dry-run
PYTHONPATH=. python scripts/publish_repos.py
```

The script reads `cases/*.yaml`, creates a repo if missing, pushes `main`, sets
topics, creates labels, and creates missing issues by title. It does not force
push or overwrite existing issues.

Manual equivalent for a new repo:

```bash
gh repo create 180DC-VIT-CHENNAI/<name> --public --source=<dir> --remote=origin --push \
  --description "..."
gh repo edit 180DC-VIT-CHENNAI/<name> --add-topic doomforge --add-topic hackathon ...
gh issue create --repo 180DC-VIT-CHENNAI/<name> --title "..." --body-file issues/ISSUE-01.md --label ...
```

## Freeze calibration

The anchors in `calibration/*.yaml` are produced by running floor, starter and
reference through the scorer, not typed by hand. After any generator or model
change:

1. regenerate public and hidden data;
2. rebuild submissions and reference repos;
3. run the scorer on floor, starter and reference;
4. update the YAML anchors and the case manifest;
5. re-run `scripts/verify_pilots.py`.

The Noyyal floor is a zero-flow forecast plus a zero buffer target; the Rasoi
floor is blanket 20% to every eligible customer for the profit anchor and zero
lifts for the accuracy anchor.

## Security checklist

- Never commit `hidden/`, `reference_sources/`, `calibration/` or
  `reference_repos/` to a public repository.
- Never attach hidden files to GitHub Actions artifacts or releases.
- Run participant code only through `doomforge.sandbox`; do not use the `local`
  mode for a team.
- The participant container must have no network and a read-only repo. The
  scorer mounts hidden data only in its own process.
- If hidden data leaks, change the hidden seed, regenerate the hidden set,
  refreeze calibration, and re-run the scorer. The public data can stay.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `ModuleNotFoundError: noyyal` / `rasoi` | Install the public packages editable; check `PYTHONPATH`. |
| Reference repo tests import the public code | Set `PYTHONPATH=<repo>/src`; the verification script does this. |
| `bwrap: execvp /venv/bin/python` | Bind the uv-managed interpreter root and use `/py/bin/python`; `sandbox.py` resolves `sys.base_prefix`. |
| Docker runner unavailable | Use bubblewrap locally; build `doomforge/<case>-sandbox` for the event. |
| Pytest count line missing | Do not add a second `-q`; the repo config already sets `-q`. |
| Hidden tests fail after a generator change | Rebuild the reference repo and hidden tests; the public data and hidden set must come from the same seed. |
| Score changes unexpectedly | Check `calibration/*.yaml` and the public data hash; a regenerated public set without a recalibration invalidates the anchors. |
