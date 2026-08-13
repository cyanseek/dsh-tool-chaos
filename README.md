# dsh-tool-chaos

**English** · [简体中文](README.zh-CN.md)

[![CI](https://github.com/cyanseek/dsh-tool-chaos/actions/workflows/ci.yml/badge.svg)](https://github.com/cyanseek/dsh-tool-chaos/actions/workflows/ci.yml)

> **Prove your DeepSeek Harness agent survives tool failures.**

`dsh-tool-chaos` turns a resilience requirement into an isolated, deterministic DSH experiment: baseline → dry-run match verification → real fault injection → machine-readable evidence → **PASS / FAIL / INCONCLUSIVE**.

It ships as four coordinated surfaces:

- a native DeepSeek Harness Cordis plugin;
- an open Agent Skill (`dsh-chaos-test`);
- a zero-runtime-dependency CLI;
- a runtime-independent TypeScript engine API.

Status: **`0.1.0-next.0` release candidate**. Local typecheck, 32 unit/CLI/real-runtime tests, Skill validation, repository verification, package inspection, and a clean rc.6 headless consumer preview pass. The project remains a prerelease while DSH is in developer preview and repeatable CI evidence accumulates.

## The user need

A successful tool call proves almost nothing about failure recovery. DSH agents and plugins also need to behave correctly when:

- the first web/GitHub/database call fails and must be retried;
- a tool exceeds its budget and receives cooperative cancellation;
- a policy denies an operation before a side effect;
- a result is blocked after execution and must not be trusted;
- a Code Mode program receives an error from a nested tool call;
- cleanup must finish without an orphan process or unresolved task.

`dsh-tool-chaos` makes those failures deterministic, bounded, visible, and reproducible.

## Fastest path: one command with Codex

After the package is published:

```bash
npx -y dsh-tool-chaos codex \
  "Prove that this DSH workflow recovers when the first web_fetch call fails"
```

The command invokes official non-interactive `codex exec` in `workspace-write` sandbox mode with the bundled autonomous experiment prompt. The Agent inspects the repository, creates an isolated profile, installs the plugin, writes the hypothesis and overlays, runs baseline/dry-run/experiment, evaluates recovery, and leaves evidence under `.dsh-chaos/`.

No project configuration is required. Human interaction is expected only when the requested experiment crosses a safety boundary such as production, a broad wildcard, external mutation, credentials, or elevated permission.

From this checkout, use:

```bash
node bin/dsh-tool-chaos.mjs codex \
  "Prove that this DSH workflow recovers when the first web_fetch call fails"
```

## Persistent Codex Plugin + Skill

One idempotent setup command installs the DSH profile bundle, a Codex marketplace plugin, and a standalone Skill fallback:

```bash
npx -y dsh-tool-chaos setup --codex --json
```

Start a new Codex thread and invoke:

```text
$dsh-chaos-test Prove the retry path survives one deterministic GitHub tool error.
```

The repository also follows the open Agent Skills layout. Users of the `skills` CLI can install only the Skill:

```bash
npx skills add cyanseek/dsh-tool-chaos --skill dsh-chaos-test -g -a codex -y
```

Or use it without permanent installation:

```bash
npx skills use cyanseek/dsh-tool-chaos --skill dsh-chaos-test --agent codex
```

Codex discovers the repository-local copy under `.agents/skills/dsh-chaos-test/`. The distributable Codex plugin lives under `plugins/dsh-tool-chaos/`.

## What the Agent actually does

| Stage | Automatic action | Gate |
|---|---|---|
| Diagnose | inspect `AGENTS.md`, Git state, Node, DSH, Codex, profiles, and relevant tests | missing tools are reported, not guessed |
| Hypothesis | define user need, steady state, fault, recovery oracle, forbidden side effects | must be falsifiable |
| Isolation | derive a collision-resistant disposable profile from the workspace path | never reuses production by default |
| Baseline | run the smallest real scenario without injection | baseline failure → INCONCLUSIVE |
| Dry-run | calculate exact would-inject decisions without changing execution | intended tool/scope must match |
| Experiment | enable one deterministic bounded fault | only after dry-run verification |
| Evaluation | compare baseline and experiment against the recovery oracle | exit code alone is insufficient |
| Report | write JSON/Markdown evidence and reproduction commands | missing evidence → INCONCLUSIVE |
| Cleanup | stop owned work and remove only owned temporary profile/resources | evidence is retained by default |

A missed dry-run target is refined automatically up to three times using a narrower tool name or argument regex. The workflow never broadens to exact `*` as a shortcut.

## What is produced

A complete Skill-driven run produces:

```text
.dsh-chaos/runs/<run-id>/
├── hypothesis.md
├── scenario.yml
├── baseline.patch.yml
├── dry-run.patch.yml
├── experiment.patch.yml
├── effective-config.yml
├── baseline.log
├── dry-run.log
├── experiment.log
├── decisions.dry-run.jsonl
├── decisions.jsonl
├── report.json
├── report.md
├── reproduce.sh
├── reproduce.ps1
├── cleanup.sh
└── cleanup.ps1
```

The CLI `run` command always writes a JSON source-of-truth report and a Markdown summary. Reports contain hashes, bounded process metadata, parsed chaos decisions, assertions, verdict, and reproduction command; raw output is excluded unless explicitly requested.

## Why this is not a duplicate

The DSH ecosystem already contains valuable projects for generic guardrails, local security audit, plugin compliance, browser control, memory, budgets, tracing, record/replay, and evaluation. This project does not replace them.

Its narrow contract is different:

> **Inject one reproducible fault into the documented DSH tool pipeline, then prove the tested Agent or plugin satisfies a declared recovery oracle.**

The moat is not the five fault primitives. It is the shared scenario contract, safe autonomous workflow, evidence schema, compatibility matrix, and future community corpus of reusable resilience tests.

## Native DSH integration

The plugin uses documented DSH/Cordis seams rather than patching the Agent loop:

| Action | Pipeline seam | Behavior | Primary contract tested |
|---|---|---|---|
| `deny` | `tools/pre-execute` | refuse before dispatch | policy/approval recovery |
| `error` | `tools/execute` | skip body; return `CHAOS_INJECTED` | retry/fallback/error routing |
| `delay` | `tools/execute` | add abort-aware latency | timeout/latency budget |
| `abort` | `tools/execute` | abort a derived signal; restore upstream signal | cancellation/quiescence |
| `block` | `tools/post-execute` | run tool, then withhold result | post-validation/result trust |

Each real or dry-run decision emits `tool-chaos/decision`. The reporter sub-plugin converts it to a stable stderr line:

```text
DSH_TOOL_CHAOS_EVENT {"plugin":"dsh-tool-chaos", ...}
```

This public JSONL boundary lets CLIs, Skills, CI, and other plugins collect evidence without private DSH logging APIs.

## Direct DSH use

Create or install into a disposable profile:

```bash
npx -y dsh-tool-chaos setup --json
```

Or use DSH directly:

```bash
dsh plugin --profile chaos-demo add dsh-tool-chaos@0.1.0-next.0
dsh --profile chaos-demo --dump-config
```

Prefer the prebuilt npm prerelease or a trusted tarball because neither requires install-time source execution:

```bash
dsh plugin --profile chaos-demo add ./dsh-tool-chaos-0.1.0-next.0.tgz
```

Git installs are supported by the repository's self-contained `prepare` build:

```bash
dsh plugin --profile chaos-demo add github:cyanseek/dsh-tool-chaos#<commit-sha>
```

pnpm 10+ may block that Git dependency's `prepare` script until the exact package key it reports is added to the profile's `pnpm-workspace.yaml` under `allowBuilds`. Treat that approval as permission to execute package code during installation; review the source and pin a commit. The npm/tarball route remains the lowest-friction default.

The bundle is safe by default:

```yaml
- id: tool-chaos
  config:
    enabled: false
    dryRun: true
    seed: dsh-tool-chaos
    allowGlobalWildcard: false
    rules: []
```

Generate a safe starter overlay:

```bash
npx -y dsh-tool-chaos init .dsh-chaos/retry.patch.yml --preset retry
```

Run an evidence-producing scenario:

```bash
npx -y dsh-tool-chaos run \
  --mode dry-run \
  --patch .dsh-chaos/retry.patch.yml \
  --task "Use web_fetch to answer the question and recover from a transient error" \
  --expect "expected stable phrase" \
  --json
```

The CLI adds an ephemeral reporter row when the supplied overlay does not contain one. It does not persistently edit the profile's rules.

## CLI

```text
dsh-tool-chaos doctor [--profile name] [--json]
dsh-tool-chaos setup [--profile name] [--source npm-or-path] [--codex] [--json]
dsh-tool-chaos init [path] [--preset retry|timeout|nested|result-block|deny] [--force]
dsh-tool-chaos run --patch file --task prompt [--mode baseline|dry-run|experiment]
                   [--expect regex] [--profile name] [--json]
dsh-tool-chaos install-plugin [--profile name] [--source npm-or-path] [--json]
dsh-tool-chaos install-skill [--global | --project path]
dsh-tool-chaos install-codex-plugin [--dir path] [--json]
dsh-tool-chaos verify [--json]
dsh-tool-chaos prompt [--lang en|zh] <requirement...>
dsh-tool-chaos codex [--cwd path] [--json] <requirement...>
```

All automation surfaces prefer `--json`; do not scrape human output when a JSON mode exists.

## Rule example

```yaml
- id: tool-chaos
  config:
    enabled: true
    dryRun: true
    seed: retry-suite-v1
    allowGlobalWildcard: false
    rules:
      - id: first-github-error
        tool: github_*
        action: error
        scope: root
        argumentsPattern: ''
        probability: 1
        afterMatches: 0
        every: 1
        maxInjections: 1
        delayMs: 1000
        message: deterministic GitHub transport failure
```

`tool` is an anchored case-sensitive glob. `argumentsPattern` runs against stable key-sorted JSON. Probability uses a stable hash; no `Math.random()` is used. Dry-run consumes the same trigger schedule as a real run.

DSH patch rows replace a target row's complete `config`; every overlay must restate all keys it depends on.

## Programmatic engine API

The engine subpath imports no Cordis or DSH runtime package:

```ts
import { ChaosEngine, resolveConfig } from 'dsh-tool-chaos/engine'

const engine = new ChaosEngine(resolveConfig({
  enabled: true,
  dryRun: false,
  seed: 'ci-retry-v1',
  rules: [{
    id: 'first-web-error',
    tool: 'web_fetch',
    action: 'error',
    maxInjections: 1,
  }],
}))

const decision = engine.decide('execute', {
  callId: 'call-1',
  rootCallId: 'call-1',
  name: 'web_fetch',
  arguments: { url: 'https://example.test' },
})
```

See `examples/engine-api.mjs`.

## Official Codex SDK route

Install the official SDK in your automation project:

```bash
npm install @openai/codex-sdk dsh-tool-chaos
```

```ts
import { readFile } from 'node:fs/promises'
import { Codex } from '@openai/codex-sdk'

const promptUrl = import.meta.resolve('dsh-tool-chaos/prompts/run-experiment.md')
const prompt = await readFile(new URL(promptUrl), 'utf8')
const codex = new Codex()
const thread = codex.startThread({
  workingDirectory: process.cwd(),
  sandboxMode: 'workspace-write',
  approvalPolicy: 'never',
})
const result = await thread.run(`${prompt}\n\n## User requirement\n\nProve retry recovery.`)
console.log(result.finalResponse)
```

A complete runnable example is in `examples/codex-sdk.mjs`. The SDK is intentionally not a production dependency of this package.

As of August 14, 2026, the official TypeScript SDK exposes `workingDirectory`, `sandboxMode`, and `approvalPolicy`, but its current `ThreadOptions` does not expose the CLI-equivalent `--ephemeral` switch. Prefer `dsh-tool-chaos codex` for one-shot CI/Agent runs that must avoid persistent session rollout files; use the SDK route when the embedding host explicitly manages session persistence. See the [official SDK README](https://github.com/openai/codex/blob/main/sdk/typescript/README.md), current [ThreadOptions](https://github.com/openai/codex/blob/main/sdk/typescript/src/threadOptions.ts), and the upstream [ephemeral option request](https://github.com/openai/codex/issues/34760).

## Safety model

- disabled and dry-run by default;
- exact global `*` requires `allowGlobalWildcard: true`;
- one injection per rule by default;
- disposable profiles by default;
- no argument rewriting, file access, or network access in the runtime plugin;
- upstream cancellation is preserved and signal replacement is restored in `finally`;
- production/shared profiles, external mutations, credentials, broad targeting, privilege changes, push, and publish require explicit human authorization;
- skipped or unobservable checks are never represented as success.

`abort` is cooperative. Same-process tools that ignore `AbortSignal` cannot be hard-killed by this plugin; the report must mark incomplete quiescence as failure or inconclusive evidence.

## Compatibility and verification

| Surface | Current state |
|---|---|
| TypeScript engine/runtime | strict compile; 32 local tests pass, including the real rc.6 registry |
| Node | 24.11.1 verified locally; GitHub CI passes on 22.19.0 and 24.x |
| DSH API | `@deepseek-ai/dsh-tools@0.1.0-rc.6` runtime integration passes |
| Real DSH consumer | rc.6 tarball install, idempotent profile add, effective-config dump, and headless dry-run preview pass |
| Codex non-interactive route | implemented with `codex exec`, ephemeral thread, `workspace-write` sandbox |
| Codex Plugin / Agent Skill | manifests, local discovery, installer, and validation included |
| npm publication | not claimed until a maintainer actually publishes the prerelease |

The real-consumer evidence above was collected on August 14, 2026 with an isolated profile and one synthetic read-only probe. DSH is in developer preview, so pin DSH/plugin versions in CI and submit compatibility evidence through the issue form.

## Discoverability

Recommended GitHub topics:

```text
dsh-plugin deepseek-harness deepseek cordis agent-skills codex
chaos-engineering fault-injection resilience-testing retry-testing timeout-testing
```

Search phrases this project intentionally answers:

```text
DeepSeek Harness retry testing
dsh fault injection
dsh timeout cancellation test
dsh Code Mode failure test
dsh plugin resilience
agent tool chaos testing
```

Add the repository to the `dsh-plugin` topic, npm, skills.sh, relevant awesome-DSH catalogs, and DSH community discussions after the first public compatibility artifact is available.

## Repository guides

- [Maintainer build prompt](prompts/maintainer-build-prompt.md)
- [Autonomous experiment prompt](prompts/run-experiment.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Support](SUPPORT.md)
- [Governance](GOVERNANCE.md)
- [Roadmap](ROADMAP.md)
- [Changelog](CHANGELOG.md)

Useful external standards and references:

- DeepSeek Harness: https://github.com/deepseek-ai/deepseek-harness
- Agent Skills specification: https://agentskills.io/specification
- Codex Skills: https://developers.openai.com/codex/skills/
- Codex non-interactive mode: https://developers.openai.com/codex/noninteractive/
- Vercel Skills CLI and directory: https://github.com/vercel-labs/skills · https://skills.sh/

## Development

```bash
npm install
npm run sync:skill
npm run check
```

Read `AGENTS.md` before changing runtime semantics. Never claim a compatibility or release gate passed unless its exact command completed.

## License

MIT
