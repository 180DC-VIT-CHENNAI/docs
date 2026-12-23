---
title: "Participant guide"
description: "Participant guide"
---

# Participant guide

1. Read [reach-model.md](reach-model.md). Those rules are how every portfolio is scored.
2. Make the code meet those rules on any valid or invalid input.
3. Replace `PortfolioOptimizer.select` with an overlap-aware search that respects every hard rule.
4. Implement `voice.narrate` with ElevenLabs.
5. Keep the public API names listed at the end of reach-model.md. Extra modules and features are welcome.

## What is evaluated
- Hidden tests on new, unseen datasets (including a 2,500-creator pool): correctness of loading, the reach model, the validator and the report, how much unique genuine reach your portfolio gets compared with the baselines, and speed.
- Security: untrusted CSV cells, no PII in outputs, no secrets in code.
- Modularity, and keeping changes reviewable.
- ElevenLabs: a working `narrate()` that reads its key from the environment.
- Judges also look at extra features, design and your write-up.

Compare your portfolio with the follower-count and greedy baselines in your PR, and explain your assumptions.
