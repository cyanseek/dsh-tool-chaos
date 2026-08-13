---
name: dsh-tool-chaos-development
description: Develop and review deterministic fault injection scenarios and runtime changes for dsh-tool-chaos. Use when modifying rules, matchers, DSH tool hooks, cancellation, tests, or release compatibility.
---

# dsh-tool-chaos development

1. Read `AGENTS.md`, `src/options.ts`, `src/core.ts`, and `src/runtime.ts` before editing.
2. Classify the change as configuration, deterministic engine, DSH adapter, reporting, or documentation. Keep it in the narrowest layer.
3. Preserve deterministic sampling: seed + rule id + tool + stable arguments + match index. Do not add runtime randomness.
4. Preserve safe defaults and dry-run schedule parity.
5. For `tools/execute`, restore any replaced signal in `finally` and await delegated work to quiescence.
6. Add a failing test before or with the implementation. Use Node's built-in test runner.
7. Run `npm run typecheck` and `npm test`.
8. For any DSH API assumption, cite the exact public type or documentation in the PR description and run the real consumer gate from `docs/LAUNCH.md`.
9. Summarize behavior changes with one reproducible YAML scenario and the expected `tool-chaos/decision` event.
