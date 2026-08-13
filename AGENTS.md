# Agent instructions for dsh-tool-chaos

## Mission

Keep this repository a deterministic, safe-by-default resilience testing standard for the documented DeepSeek Harness tool pipeline. The product has four coordinated surfaces: DSH runtime plugin, machine reporter, non-interactive CLI/API, and Agent Skill/Codex Plugin. Keep one public scenario/report contract across all of them.

## Required commands

Before proposing a change:

```bash
npm run typecheck
npm test
npm run validate:skill
```

Before a release candidate:

```bash
npm run check
```

Build-only peer shims are not compatibility evidence. Run the real isolated DSH consumer gate in `docs/LAUNCH.md` before claiming compatibility.

## Architectural boundaries

- `src/options.ts`: DSH-independent config parsing; fail closed.
- `src/core.ts`: deterministic engine; no DSH/Cordis runtime imports.
- `src/engine.ts`: public runtime-independent API facade.
- `src/runtime.ts`: thin adapter over documented DSH tool seams.
- `src/reporter-runtime.ts`: stable JSONL evidence adapter without Schemastery runtime dependency.
- `src/config.ts` and `src/reporter.ts`: Loader/Schemastery facades.
- `bin/dsh-tool-chaos.mjs`: zero-runtime-dependency machine CLI; prefer `--json` contracts.
- `plugins/dsh-tool-chaos/`: Codex Plugin distribution.
- `.agents/skills/dsh-chaos-test/`: repository-local/open Agent Skill; must remain byte-identical to the plugin Skill. Run `npm run sync:skill` after changing the canonical plugin Skill.
- `prompts/`: complete maintainer and end-user prompts.
- `schemas/`: versioned scenario/report contracts.

## Runtime invariants

- Function plugins use named exports. Do not add a default export.
- Never mutate `exec.arguments`, call identity, or tool identity.
- A wrapper may replace `exec.signal` only for its delegated lifetime and must restore it in `finally`.
- Never abandon delegated work; cooperative cancellation must reach quiescence.
- `Math.random()`, wall-clock-dependent sampling, and unordered object serialization are forbidden.
- Keep `enabled: false`, `dryRun: true`, `maxInjections: 1`, and global wildcard opt-in as safe defaults.
- Dry-run consumes the same trigger schedule as real injection.
- First-trigger-wins semantics within one phase are public behavior.
- The stable evidence prefix is `DSH_TOOL_CHAOS_EVENT `.
- DSH row overlays replace complete `config`; examples and generated patches must restate every key they rely on.

## Agent/CLI invariants

- Default to a collision-resistant disposable profile derived from the workspace path.
- Do not query the network in `doctor`; installation commands may use npm/npx explicitly.
- Never select production/shared profiles implicitly.
- Never treat a zero exit code as a complete resilience pass.
- Missing install, matching, safety, or observation evidence maps to INCONCLUSIVE.
- Do not bypass Codex/DSH sandbox or approval controls.
- No push, publish, tag, remote mutation, credential change, or external destructive action without explicit authorization.
- CLI JSON is the source of truth; human output is a presentation layer.

## Test requirements by change

- New action: phase mapping, runtime adapter, dry-run, structured diagnostics, README table.
- New matcher: positive, negative, malformed, deterministic serialization.
- Cancellation: upstream abort, injected abort, signal restoration, non-abandonment.
- Reporter: exact JSON line and dry-run filtering.
- CLI: non-interactive subprocess test and stable exit/JSON contract.
- Skill: frontmatter, trigger description, required resources, local/plugin parity.
- Schema: backward-compatibility note and fixture validation.
- DSH API update: authoritative source reference plus real consumer evidence.

## Product priorities

1. Real DSH consumer compatibility artifact.
2. Versioned scenario runner and schema validation in CLI.
3. Recovery-oracle/JUnit/SARIF adapters.
4. Public scenario corpus and compatibility matrix.
5. “Chaos Verified” evidence badge backed by public artifacts.

Avoid generic security scanning, production infrastructure chaos, model judging, browser automation, stealth injection, or unrelated Agent orchestration.
