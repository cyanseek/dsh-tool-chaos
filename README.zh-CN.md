# dsh-tool-chaos

[English](README.md) · **简体中文**

[![CI](https://github.com/cyanseek/dsh-tool-chaos/actions/workflows/ci.yml/badge.svg)](https://github.com/cyanseek/dsh-tool-chaos/actions/workflows/ci.yml)

> **证明你的 DeepSeek Harness Agent 真能扛住工具故障。**

`dsh-tool-chaos` 把一句韧性需求变成一个隔离、确定性、可复现的 DSH 实验：**基线 → dry-run 命中验证 → 真实故障注入 → 机器证据 → PASS / FAIL / INCONCLUSIVE**。

项目同时提供四个一致入口：

- 原生 DeepSeek Harness Cordis 插件；
- 开放 Agent Skill：`dsh-chaos-test`；
- 零运行时依赖 CLI；
- 与 DSH 解耦的 TypeScript 确定性引擎 API。

当前状态：**`0.1.0-next.0` 发布候选版**。本地类型检查、32 项单元/CLI/真实运行时测试、Skill 校验、仓库校验、npm 包检查和一次干净的 rc.6 headless consumer preview 均已通过。DSH 仍处于 developer preview，本项目会在积累可重复 CI 证据期间保持预发布状态。

## 我们解决的需求

“工具成功调用一次”几乎不能证明 Agent 有韧性。真实 DSH Agent/插件还必须正确处理：

- 第一次 web、GitHub、数据库调用失败，需要自动重试或 fallback；
- 工具超过预算，被协作式取消；
- 策略在副作用前拒绝操作；
- 工具已经执行，但结果被后置策略阻断，不能继续信任；
- Code Mode 程序内部的嵌套工具失败；
- 取消后必须完全停止，不能留下孤儿进程或未决任务。

`dsh-tool-chaos` 把这些故障变成**确定、有限、可观察、可复现**的测试输入。

## 最快使用：一条命令交给 Codex

npm 预发布后直接执行：

```bash
npx -y dsh-tool-chaos codex \
  "证明第一次 web_fetch 失败后，这个 DSH 工作流能够自动恢复"
```

命令会通过官方非交互 `codex exec`，在 `workspace-write` 沙箱中加载仓库内完整自治实验 Prompt。Agent 会自动检查项目、创建隔离 profile、安装插件、编写假设与 overlay、执行 baseline/dry-run/experiment、判断恢复预言机，并把证据写入 `.dsh-chaos/`。

正常安全场景不需要项目配置，也不需要人工回答。只有当实验涉及生产、宽泛通配、外部写操作、凭据或提权时，才应要求一次明确授权。

在当前源码 checkout 中运行：

```bash
node bin/dsh-tool-chaos.mjs codex \
  "证明第一次 web_fetch 失败后，这个 DSH 工作流能够自动恢复"
```

## 持久安装 Codex Plugin + Skill

一条幂等命令同时安装 DSH profile bundle、Codex marketplace plugin 和独立 Skill fallback：

```bash
npx -y dsh-tool-chaos setup --codex --json
```

重新开启 Codex thread 后执行：

```text
$dsh-chaos-test 证明重试路径能够承受一次确定性的 GitHub 工具错误。
```

项目也遵循开放 Agent Skills 布局。使用 `skills` CLI 可以只安装 Skill：

```bash
npx skills add cyanseek/dsh-tool-chaos --skill dsh-chaos-test -g -a codex -y
```

也可以不永久安装，直接使用：

```bash
npx skills use cyanseek/dsh-tool-chaos --skill dsh-chaos-test --agent codex
```

Codex 会从 `.agents/skills/dsh-chaos-test/` 发现仓库本地 Skill；可分发 Codex Plugin 位于 `plugins/dsh-tool-chaos/`。

## Agent 会完整做什么

| 阶段 | 自动动作 | 门禁 |
|---|---|---|
| 诊断 | 检查 `AGENTS.md`、Git 状态、Node、DSH、Codex、profile 与相关测试 | 缺失工具必须如实报告 |
| 假设 | 定义用户需求、稳态、故障、恢复预言机和禁止副作用 | 必须可证伪 |
| 隔离 | 根据 workspace 路径生成低碰撞一次性 profile | 默认禁止复用生产 profile |
| 基线 | 无故障运行最小真实场景 | 基线失败 → INCONCLUSIVE |
| Dry-run | 精确计算“将要注入”的决策，不改变执行 | 必须验证工具名和 scope |
| 实验 | 只启用一个有限、确定性故障 | dry-run 通过后才允许 |
| 评估 | 按恢复预言机比较基线与实验 | 不能只看退出码 |
| 报告 | 生成 JSON/Markdown 证据和复现命令 | 证据缺失 → INCONCLUSIVE |
| 清理 | 停止本轮工作，只删除本轮临时 profile/资源 | 默认保留证据 |

Dry-run 未命中时，Agent 会自动收窄或调整工具名/参数正则，最多三次；绝不会为了省事扩大成精确 `*`。

## 最终产出

完整 Skill 流程会生成：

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

CLI 的 `run` 命令必定生成 JSON 源报告与 Markdown 摘要，包含输出哈希、有界进程元数据、解析后的混沌决策、断言、verdict 和复现命令。除非显式要求，报告不嵌入原始 stdout/stderr。

## 为什么不是撞车项目

DSH 生态已经有通用 guardrail、本机安全审计、插件合规检查、浏览器、记忆、预算、trace、record/replay 和 eval 等项目。我们不替代它们。

本项目的窄契约不同：

> **在 DSH 已公开的工具流水线中注入一个可复现故障，然后证明被测 Agent/插件满足声明的恢复预言机。**

真正的护城河不是五种 action，而是统一的场景契约、安全自治流程、证据 schema、兼容矩阵，以及后续可共享的社区韧性场景库。

## 原生 DSH 接入

插件只使用公开 DSH/Cordis seam，不修改 Agent loop：

| Action | 流水线扩展点 | 行为 | 主要验证契约 |
|---|---|---|---|
| `deny` | `tools/pre-execute` | 分发前拒绝 | 策略/审批恢复 |
| `error` | `tools/execute` | 不调用主体，返回 `CHAOS_INJECTED` | 重试/fallback/错误路由 |
| `delay` | `tools/execute` | 增加可响应取消的延迟 | timeout/延迟预算 |
| `abort` | `tools/execute` | 中止派生 signal，并恢复上游 signal | 取消/完全停止 |
| `block` | `tools/post-execute` | 工具执行后扣留结果 | 后置验证/结果可信度 |

每次真实或 dry-run 决策都发出 `tool-chaos/decision`。reporter 子插件把它转换成稳定 stderr：

```text
DSH_TOOL_CHAOS_EVENT {"plugin":"dsh-tool-chaos", ...}
```

CLI、Skill、CI 和其他插件可以依赖这个公开 JSONL 边界，不必抓取 DSH 私有日志。

## 直接在 DSH 使用

自动创建并安装到隔离 profile：

```bash
npx -y dsh-tool-chaos setup --json
```

也可以直接调用 DSH：

```bash
dsh plugin --profile chaos-demo add dsh-tool-chaos@0.1.0-next.0
dsh --profile chaos-demo --dump-config
```

优先使用已经构建好的 npm prerelease 或可信 tarball；它们不需要安装期执行源码：

```bash
dsh plugin --profile chaos-demo add ./dsh-tool-chaos-0.1.0-next.0.tgz
```

仓库也提供自包含 `prepare` 构建，因此可以从 Git 安装：

```bash
dsh plugin --profile chaos-demo add github:cyanseek/dsh-tool-chaos#<commit-sha>
```

pnpm 10+ 可能先阻止 Git 依赖的 `prepare`。只有审查源码后，才把 pnpm 报出的精确包键加入该 profile 的 `pnpm-workspace.yaml` → `allowBuilds`，并固定 commit。这个允许等同于授权安装期执行代码；因此 npm/tarball 仍是默认的低摩擦路径。

bundle 安装后的安全默认值：

```yaml
- id: tool-chaos
  config:
    enabled: false
    dryRun: true
    seed: dsh-tool-chaos
    allowGlobalWildcard: false
    rules: []
```

生成安全 starter：

```bash
npx -y dsh-tool-chaos init .dsh-chaos/retry.patch.yml --preset retry
```

执行并生成证据：

```bash
npx -y dsh-tool-chaos run \
  --mode dry-run \
  --patch .dsh-chaos/retry.patch.yml \
  --task "使用 web_fetch 回答问题，并从一次临时错误中恢复" \
  --expect "预期稳定文本" \
  --json
```

如果 overlay 没有 reporter row，CLI 会临时添加一个；不会持久修改 profile 的规则。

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

自动化必须优先使用 `--json`，存在 JSON 模式时不要抓人类文本。

## 规则示例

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

`tool` 是区分大小写、锚定全字符串的 glob；`argumentsPattern` 针对键稳定排序后的 JSON；概率使用稳定哈希，不使用 `Math.random()`；dry-run 与真实运行消耗相同调度预算。

DSH patch row 会替换目标 row 的完整 `config`，因此每个 overlay 都必须重述所依赖的全部字段。

## 编程 API

`dsh-tool-chaos/engine` 不导入 Cordis 或 DSH runtime：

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

完整示例见 `examples/engine-api.mjs`。

## 官方 Codex SDK 路径

在自动化项目中安装：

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
const result = await thread.run(`${prompt}\n\n## User requirement\n\n证明重试恢复。`)
console.log(result.finalResponse)
```

可执行示例位于 `examples/codex-sdk.mjs`。Codex SDK 不作为本包生产依赖。

截至 2026-08-14，官方 TypeScript SDK 已提供 `workingDirectory`、`sandboxMode` 和 `approvalPolicy`，但当前 `ThreadOptions` 尚未提供与 CLI `--ephemeral` 等价的选项。一次性、无会话残留的 CI/Agent 运行优先使用上面的 `dsh-tool-chaos codex`；SDK 路径适合由宿主明确管理会话持久化的嵌入式自动化。参见 [官方 SDK README](https://github.com/openai/codex/blob/main/sdk/typescript/README.md)、[ThreadOptions](https://github.com/openai/codex/blob/main/sdk/typescript/src/threadOptions.ts) 与 [ephemeral 能力请求](https://github.com/openai/codex/issues/34760)。

## 安全模型

- 默认禁用、默认 dry-run；
- 精确全局 `*` 需要 `allowGlobalWildcard: true`；
- 每条规则默认只注入一次；
- 默认使用一次性 profile；
- 运行时插件不改写参数、不读写文件、不访问网络；
- 保留上游取消，并在 `finally` 恢复 signal；
- 生产/共享 profile、外部写入、凭据、宽匹配、提权、push、publish 必须明确人工授权；
- 跳过或无法观察的检查绝不能表示为成功。

`abort` 是协作式取消。忽略 `AbortSignal` 的同进程工具无法被插件硬杀；此时报告必须把不完整 quiescence 判为失败或证据不足。

## 兼容性与验证状态

| 表面 | 当前状态 |
|---|---|
| TypeScript 引擎/运行时 | 严格编译；32 项本地测试通过，包含真实 rc.6 registry |
| Node | 已在 24.11.1 本地验证；GitHub CI 的 22.19.0 与 24.x 均通过 |
| DSH API | `@deepseek-ai/dsh-tools@0.1.0-rc.6` 运行时集成通过 |
| 真实 DSH consumer | rc.6 tarball 安装、profile 幂等添加、有效配置 dump 与 headless dry-run preview 均通过 |
| Codex 非交互入口 | 使用 `codex exec`、ephemeral thread、`workspace-write` sandbox |
| Codex Plugin / Agent Skill | manifest、本地发现、安装器和校验器已包含 |
| npm 发布 | 只有维护者真的发布后才可宣称完成 |

以上真实 consumer 证据于 2026-08-14 使用隔离 profile 和一个合成只读探针获得。DSH 仍处于 developer preview；CI 应固定 DSH/plugin 版本，并通过兼容性 issue form 提交证据。

## 如何被用户搜到

推荐 GitHub topics：

```text
dsh-plugin deepseek-harness deepseek cordis agent-skills codex
chaos-engineering fault-injection resilience-testing retry-testing timeout-testing
```

项目要明确覆盖这些搜索意图：

```text
DeepSeek Harness retry testing
dsh fault injection
dsh timeout cancellation test
dsh Code Mode failure test
dsh plugin resilience
agent tool chaos testing
```

第一份公开兼容性证据完成后，应同步进入 `dsh-plugin` topic、npm、skills.sh、主流 awesome-DSH 目录与 DSH 社区讨论。

## 仓库指南

- [维护者构建 Prompt](prompts/maintainer-build-prompt.zh-CN.md)
- [自治实验 Prompt](prompts/run-experiment.zh-CN.md)
- [贡献指南](CONTRIBUTING.zh-CN.md)
- [安全策略](SECURITY.md)
- [支持](SUPPORT.md)
- [治理](GOVERNANCE.md)
- [路线图](ROADMAP.md)
- [变更日志](CHANGELOG.md)

外部标准与参考：

- DeepSeek Harness：https://github.com/deepseek-ai/deepseek-harness
- Agent Skills 规范：https://agentskills.io/specification
- Codex Skills：https://developers.openai.com/codex/skills/
- Codex 非交互模式：https://developers.openai.com/codex/noninteractive/
- Vercel Skills CLI / 目录：https://github.com/vercel-labs/skills · https://skills.sh/

## 开发

```bash
npm install
npm run sync:skill
npm run check
```

修改运行时语义前阅读 `AGENTS.md`。任何兼容性或发布门禁，只有精确命令真实完成后才可宣称通过。

## 许可

MIT
