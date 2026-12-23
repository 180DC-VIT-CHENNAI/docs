---
title: "Roadmap"
description: "Roadmap"
---

# Roadmap

The seven phases from the project brief. Status reflects what is *runnable and
tested in CI*, not what has text written to claim it.

| Phase | Name | Status |
|---|---|---|
| 1 | MVP — text goal, structured plan, terminal and file tools, results | **Done** |
| 2 | Desktop agent — app launching, mouse/keyboard, screenshots, verification | **Done** |
| 3 | Browser agent — Playwright navigation, interaction, downloads | **Done** (Chromium verified) |
| 4 | Visual agent — OCR, UI-element detection, screen understanding, recovery | **Done** (Tesseract *binary* still a separate install) |
| 5 | Autonomous loop — observe, verify, replan, failure recovery | **Done** |
| 6 | Voice + memory — STT, TTS, persistent local memory | **Partial** — memory done; voice is code-only, unverified |
| 7 | Polish — desktop UI, logs, permission controls, task history, demo workflows | **Partial** — CLI and events logs done, web UI being added, task history done |

## What is genuinely complete

- Local model integration via Ollama with loopback-only enforcement, retry on
  transient failures, and a deterministic offline brain that makes the project
  runnable with no model.
- Full autonomous loop (verified steps, replanning within budget).
- Filesystem sandbox; terminal, browser, desktop, screen, voice tool groups.
- SQLite memory with semantic recall and full erasure.
- Verification engine with exit codes, file existence, regex, numeric
  tolerance, HTTP health checks, and injection detection.
- Web and CLI interfaces; audit and event logs; structured progress.

## What is NOT done (be honest about these)

- **OCR needs Tesseract.** The Python shim is installed; the engine is not. The
  agent reports this rather than failing, which is the right behaviour but does
  not amount to a verified OCR pipeline.
- **Voice is code-only.** Whisper and Piper are merely imported in
  `PyWisperBackend`-style lazy wrappers; no STT/TTS path has been run.
- **No model-quality evaluation exists.** Plan correctness, hallucination rate,
  and latency are not measured. The brief assigns evaluation to the AI/ML role
  and it should be a priority for a serious demo.
- **No fine-tuning or prompting evaluation beyond a single system prompt.**
- **Desktop *element detection* is text-based** (OCR + keyword window
  matches), not a learned object detector.
- **No scheduler, no long-running daemon mode**, no multi-user separation.
- **No model packaging** (`ollama pull` instructions are manual).

## Next steps, in order of impact

1. Run the Tesseract binary install in CI (instead of skipping OCR tools).
2. Actually verify Whisper and Piper; report real latency numbers.
3. Introduce a model-evaluation harness (`app/eval` — placeholder present) to
   measure scenario completion rate across models, temperatures, and prompts.
4. Replace keyword window matching with a small perception model.
5. Add a permission-control panel to the web UI so confirmation is clickable.
6. Document and benchmark first-run latency on a CPU-only laptop.