---
title: "Safety and security model"
description: "Safety and security model"
---

# Safety and security model

This agent can control a computer. That is the whole point, and it is also the
risk. This document states, precisely and without overclaim, what is guaranteed,
how, and by which file and test; what is deliberately left to the user; and
what is **not** guaranteed.

## Permission levels (from the project brief)

| Level | Examples | Policy |
|---|---|---|
| `read_only` | Read files, screenshots, logs | Allowed |
| `low` | Open apps, navigate, search | Allowed |
| `moderate` | Create or edit project files | Confirm |
| `high` | Delete files, install software, external messages | Explicit confirmation |
| `critical` | Financial, legal, security-sensitive actions | Blocked by default |

`app/safety/policy.py` (`evaluate_action`) is the single point of truth. Tests:
`tests/test_safety.py`.

## Guarantees enforced in code (each with the file that enforces it)

1. **Risk is graded per invocation by the tool, not by the plan.**
   `DeskAgent._authorize` calls `tool.assess_risk(action.arguments)`. The
   `PlannedAction.risk_level` field is advisory only. A model hallucinating
   `"read_only"` for `file.delete` still gets `HIGH`. Test:
   `tests/test_loop.py::test_model_cannot_downgrade_risk_by_declaring_it`.

2. **Filesystem sandbox.** Every file tool calls `PathGuard.resolve`, which
   resolves against `workspace_root` and refuses anything outside it. Tests:
   `tests/test_paths.py`, `tests/test_fs_tools.py::test_all_file_tools_*`.

3. **No shell.** `terminal.run` builds an argv list via `shlex.split` and calls
   `subprocess.run(..., shell=False)`. No public entry point uses `shell=True`.
   Test: `tests/test_terminal_tools.py`.

4. **Conservative command grading.** `is_read_only_command` returns `True` only
   for genuinely read-only programs (`git status`); `python script.py` is
   *not* considered read-only. `_tests`: `tests/test_terminal_tools.py`.

5. **Critical clamping.** `TaskPlanner.validate` downgrades `CRITICAL` to
   `HIGH` so that a model can not itself mark something "critical" and then
   execute it. Tests: `tests/test_brain_and_planner.py`.

6. **Argument validation never crashes.** Malformed or hallucinated arguments
   become `ToolResult.fail(...)`. Implemented once in `BaseTool` via
   `__init_subclass__`. Tests: every `test_*_tools.py::*argument*` case.

7. **No external LLM endpoint.** `ensure_local` in `app/brain/ollama.py` refuses
   any base URL that is not loopback. The agent works offline via
   `HeuristicBrain`. Tests: `tests/test_brain_and_planner.py::test_remote_urls_are_refused`,
   `test_loopback_urls_are_allowed`.

8. **Loopback-only health checks.** `VerificationEngine.is_loopback_url` refuses
   non-loopback `url`s. Tests: `tests/test_verification_extended.py`.

9. **Prompt injection is detected and surfaced** (not silently treated as
   instructions). `app/safety/injection.py::detect` flags common injection
   phrasings and chat-template markers; the loop records a `security` memory and
   emits `injection_warning`; the transcript prints `WARNING:`. Test:
   `tests/test_injection.py`.

10. **Memory stays local and is erasable.** SQLite under `data_dir`, no
    network. `MemoryStore.clear()`. Tests: `tests/test_memory.py`.

11. **Auditable.** Every run appends to a JSONL file under `data_dir`.
    Tests: `tests/test_audit.py`.

## Guarantees deliberately *not* made (honesty section)

- **A successful run does not mean the model's reasoning was safe.** The policy
  layer must be what says "no". This is why risk is graded by the tool.
- **Prompt injection is not defeated.** `sanitize(...)` wraps and delimits untrusted
  content, but nothing at the prompt layer reliably stops a determined attacker
  from misleading a sufficiently gullible model. The real protection is *not*
  lying to the user that the text has been vetted: it is the structural
  guarantees above holding regardless of what the model believes.
- **`desktop.click`, `desktop.type`, and `desktop.key` inject input at
  absolute coordinates.** There is no UI-element assertion before they run;
  the operator is expected to preview and confirm. Input synthesis is also not
  covered by the test suite (it would hijack the developer's machine), so
  those tools have *validation* coverage only.
- **The sandbox is a path boundary, not a kernel boundary.** A tool with its own
  filesystem access bypasses it. All file access must go through
  `PathGuard`. Arbitrary command execution is *not* sandboxed at the OS level:
  `terminal.run` can run any binary. Confirmation gates are the only thing
  between the model and that.
- **OCR accuracy is untested.** The Tesseract binary is a separate install; only
  the Python shim and the fall-back path are verified.
- **Speech (Whisper / Piper) is unverified code.** Backends exist; they have
  never run on this machine. Report them as experimental.
- **Plan quality depends on the model.** `HeuristicBrain` is a keyword router;
  Ollama models vary enormously. No model-accuracy evaluation is in CI.
- **There is no authentication** for the web UI. It binds strictly to loopback
  (127.0.0.1) precisely so this does not need to be solved. Exposing it on a
  network requires you to solve authorisation at the network layer yourself —
  do not just change the bind address.

## How to report a security issue

Do **not** open a public GitHub issue with a reproducible exploit.

Email the maintainers with a subject line starting with `[SECURITY]`:

- Affected subsystem (`sandbox`, `policy`, `injection`, `loopback`, `tool`),
- A reproduction (ideally a test that fails before the fix),
- Expected versus observed behaviour,
- Affected commit (use `git rev-parse HEAD`).

You will get an acknowledgement within a week. Fixing the issue and crediting
the reporter in `CHANGELOG` and `SECURITY` is the project's normal process.