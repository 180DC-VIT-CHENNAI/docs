---
title: "Architecture"
description: "Architecture"
---

# Architecture

This document is a technically precise, file-by-file map of the agent. It assumes
you have read the README at the repository root.

## The loop

The whole product is a single cycle, implemented in `app/loop/agent.py`
(`DeskAgent.run`):

```
GOAL -> PLAN -> POLICY -> ACT -> OBSERVE -> VERIFY -> REPLAN -> COMPLETE
```

1. `DeskAgent.run` calls `TaskPlanner.create_plan(goal)`, which delegates to the
   brain (`app/brain/`) and validates every step against the registered tool
   set before execution.
2. Each `PlannedAction` is handed to its implementation looked up via
   `ToolRegistry.get`.
3. Risk is graded by `tool.assess_risk(action.arguments)` — never by the plan.
4. `SafetyPolicy.evaluate_action` and (if needed) the `ConfirmCallback` decide
   whether the action may run.
5. The tool runs inside its sandbox and returns a `ToolResult`.
6. `VerificationEngine.verify` compares the *real* observed output against the
   step's `VerificationSpec`.
7. On failure, `_replan` feeds the sanitised observation and the
   `failure_category` back to the brain; replanning is bounded by `max_replans`.
8. The run reports `completed` only if every step was verified.

Live progress is published through an `EventBus` (`app/observability/events.py`)
to any subscriber (the CLI's `--trace`, the web UI, tests).

## Module map

### Core runtime
- `app/config.py` — `Settings` (pydantic), loaded from `DESK_AGENT_*` env vars.
- `app/factory.py` — `build_agent()` wiring: the single construction path.
- `app/planner/schemas.py` — `RiskLevel`, `VerificationMode`, `VerificationSpec`,
  `PlannedAction`, `TaskPlan`. Pydantic-validated, `extra="forbid"`.
- `app/planner/planner.py` — `TaskPlanner` (brain + registry + validation).
- `app/loop/state.py` — `RunStatus`, `StepStatus`, `StepRecord`, `RunReport`.
- `app/loop/agent.py` — `DeskAgent` and `_authorize`, `_execute`, `_replan`.
- `app/observability/events.py` — `EventType`, `AgentEvent`, `EventBus`, `EventRecorder`.

### Reasoning (`app/brain/`)
- `base.py` — `Brain` abstract class, `BrainContext`, `BrainError`,
  `extract_json_payload`, `coerce_plan`.
- `ollama.py` — `OllamaBrain`: local inference only over loopback, with retry
  and a `TransientBrainError` distinction.
- `rules.py` — `HeuristicBrain`: deterministic offline fallback so the loop
  runs with zero models and zero network.
- `prompts.py` — system prompt, plan prompt, replan prompt.

### Safety (`app/safety/`)
- `policy.py` — `evaluate_action` (five permission levels) and `SafetyDecision`.
- `audit.py` — `AuditLog`: append-only JSONL under the data directory.
- `injection.py` — `detect` / `sanitize` / `InjectionFinding`.

### Verification
- `app/verification/engine.py` — `VerificationEngine`, `VerificationResult`,
  `VerificationContext`, `is_loopback_url`. Modes: `equals`, `contains`,
  `non_empty`, `not_contains`, `regex`, `numeric`, `exit_code`, `file_exists`,
  `file_absent`, `http_status`.

### Tool layer (`app/tools/`)
Every tool subclasses `BaseTool` (`base.py`): `name`, `risk_level`,
`description`, `ArgumentsModel`, `validate_arguments`, `assess_risk`, `run`.
`run()` returns a `ToolResult` and never raises on expected failures.

- `paths.py` — `PathGuard`, `SandboxViolation`.
- `registry.py` — `ToolRegistry`, `ToolSpec`, prompt catalogue.
- `fs.py` — `file.*` (sandboxed).
- `terminal.py` — `terminal.run` (argv list, no shell; optional background),
  `terminal.read_log`.
- `browser.py` — `BrowserSession` (Playwright, local Chromium) + `browser.*`.
- `desktop.py` — screenshot, click, type, key, launch_app (lazy deps).
- `window.py` — `window.*` (lazy `pygetwindow` backend, injectable).
- `system.py` — `system.info`, `system.disk`, `system.health`.
- `perception.py` — `screen.*`, OCR (`OcrBackend` injectable).
- `voice.py` — `voice.record/transcribe/speak` (lazy backends).
- `memory_tools.py` — `memory.remember`, `memory.search`.

Build factories `build_*_tools(...)` return lists. All core tools are registered
in `build_registry` in `app/factory.py`.

### Memory
- `app/memory/store.py` — `MemoryStore` (SQLite, hashed bag-of-words embeddings,
  `remember`, `search`, `recent`, `clear`, `count`). Dependencies optional.

### UI
- `app/ui/cli.py` — `desk-agent`: `run` (`--trace`, `--yes`, `--max-steps`),
  `tools`, `doctor`, `history`, `memory`.
- `app/ui/web.py` (NEW in the second enhancement round) — loopback-only web UI.

### Eval
- `app/eval/harness.py`, `scenarios.py`, `metrics.py` — offline evaluation.

## Data flow: from goal to transcript

`TaskPlan` (JSON) → `TaskPlanner.validate` → `DeskAgent.run` emits events and
produces a `RunReport` → `report.transcript()` (CLI) or `report.model_dump_json`
(wiring in). Every step is recorded in `StepRecord` with `PlannedAction`,
risk level, policy `SafetyDecision`, `ToolResult`, `VerificationResult`, and a
note. The report's status is `completed` only if every step verified.

## Extension points

- New brain: subclass `Brain`, implement `generate_plan`, and pass it to
  `TaskPlanner`. The agent does not depend on the LLM API.
- New tool: subclass `BaseTool`, add a `build_*_tools()` factory, register it in
  `build_registry`. Automatic inclusion in the model prompt catalogue.
- New verification mode: add to `VerificationMode`, extend `VerificationSpec`
  validation, implement in `VerificationEngine.verify`.
- New observer: `EventBus.subscribe(callback)`. Observers must be exception-safe.
- New eval scenario: add to `app/eval/scenarios.py`, re-run `examples/run_eval.py`.