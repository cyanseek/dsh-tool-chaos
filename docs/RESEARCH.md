# DeepSeek Harness 插件生态扫描与机会判断

快照日期：**2026-08-13**

目标：为个人开发者选择一个“刚需、空白、能快速交付、容易形成生态影响力”的 DSH 插件方向。

## 1. 调研范围

本轮不是只搜仓库名，而是分五层核对：

1. **官方架构与扩展点**：README、Cordis 插件教程、工具子系统文档、CLI 插件管理源码。
2. **GitHub 主题生态**：`dsh-plugin` topic；快照时 GitHub topic 页显示约 299 个公开仓库，但其中有镜像、占位、无关项目和同名集合，不能把数量直接当作可用插件数。
3. **社区目录**：`awesome-dsh-plugins` 的分类清单与兼容性说明；其 README 快照列出 180 个“单插件”，另有技能、集合和基础设施类别，并明确提醒“收录不等于兼容/安全”。
4. **关键词空白扫描**：针对 observability、policy、approval、budget、replay、eval、sandbox、worktree、supply chain、DLP、chaos、fuzz、lifecycle、bisect 等主题做组合搜索。
5. **代码成熟度抽检**：阅读通用安全、插件检查、模板和 OpenGuardrails DSH 适配器的 README/源码，区分“占了名字”与“已经形成产品”。

## 2. 官方平台事实

- DSH 由 Cordis 驱动，插件使用命名导出的 `apply(ctx, config)`；配置列表并发启动，加载顺序不能替代服务依赖。
- 工具流水线提供：
  - `tools/pre-execute`：allow / deny / ask；
  - `ctx.tools.guard()`：不可被后续监听器放宽的单调拒绝；
  - `tools/execute`：timeout / retry / metrics 等环绕包装；
  - `tools/post-execute`：接受、替换、附加上下文或阻断结果；
  - `tools/result`：冻结后的观察事件。
- Code Mode 子调用重新进入完整工具流水线，因此同一插件可以覆盖原生调用与嵌套调用。
- `dsh plugin --profile ...` 本质上在 profile 目录内转发给 pnpm，再根据包的 `dsh.bundle.patch` 调整 bundle 层。安装脚本发生在插件激活之前，所以“安装前供应链门禁”不能只靠普通运行时插件实现。
- 官方仍将项目标为 developer preview；工具 API 和包版本需要 canary 验证。

## 3. 已经拥挤、首发不建议进入的方向

| 方向 | 已观察到的代表 | 判断 |
|---|---|---|
| 浏览器 / Computer Use | `dsh-browser`、`dsh-computer-use`、browser panel/bridge | 用户价值高，但竞争激烈、集成重 |
| 记忆 / 上下文 | memory evolve、context doctor、session health 等 | 同质化明显，难抢首要心智 |
| 工作流 / 多 Agent | workflow、Agent Teams、A2A、deep research | 已有多种实现，需更大产品投入 |
| 通用安全审计 | `dsh-security-audit` | 已有成熟只读扫描、脱敏和大量测试 |
| 通用 guardrail / 审批 | OpenGuardrails DSH、tool-policy、tool-approval、auto-approval | 通用入口已有人做，差异化困难 |
| 观测 / 追踪 | `dsh-trace` 等 | 已有占位和实现，除非做标准兼容层 |
| 预算 / 配额 | agent-budget、turn-budget 等 | 已有人进入 |
| 回放 / 评测 / 回归 | record-replay、agent-eval、batch-regression | 已有人进入，部分仍早期 |
| 沙箱 / Worktree | 多个 sandbox 适配器、dsh-worktree | 已经形成一组供应者 |
| 插件静态合规检查 | `dsh-plugin-check`、plugin template/dev skill | 已有明确检测矩阵与测试体系 |
| Profile 故障二分 | `dsh-bisect-debug` | 已有早期实现/占位 |

## 4. 仍值得做的空白

评分维度：需求强度、关键词空白、与 DSH 原生契合度、个人开发者交付速度、可传播性。10 分最高。

| 排名 | 方向 | 需求 | 空白 | 原生契合 | 交付 | 传播 | 加权判断 |
|---:|---|---:|---:|---:|---:|---:|---|
| 1 | **确定性工具故障注入 / Chaos testing** | 9 | 10 | 10 | 9 | 9 | 最佳首发 |
| 2 | Tool schema property fuzzer / contract corpus | 8 | 10 | 9 | 7 | 8 | 很好的第二插件 |
| 3 | 实时 secret-output DLP / trajectory sanitizer | 10 | 7 | 9 | 7 | 9 | 刚需，但与 OpenGuardrails 部分重叠 |
| 4 | 插件生命周期泄漏 / hot-reload detector | 8 | 9 | 8 | 6 | 7 | 技术价值高，需深入 Cordis 内部 |
| 5 | Plugin lock / provenance / reproducible install | 9 | 9 | 5 | 5 | 8 | 重要，但必须做 CLI + runtime 混合产品 |

### 为什么首选 Chaos testing

1. **空白更干净**：在 `dsh-plugin` topic 和全 GitHub 的 chaos/fault-injection 组合搜索中，没有发现明确同类插件。此结论是关键词快照，不是数学上的不存在证明。
2. **需求跨插件**：重试、超时、审批、策略、回放、沙箱、指标、Agent 自恢复都需要失败样本；它服务整个插件作者群，而不是单一用户场景。
3. **充分利用 DSH 差异化**：不是普通 MCP server，而是直接使用三个工具 pipeline seam，并区分根调用和 Code Mode 子调用。
4. **容易证明质量**：可以用固定 seed、明确 error code、事件指纹和单元测试展示“同一场景必然复现”。
5. **个人开发者可控**：无云服务、无浏览器驱动、无数据库、无模型调用，首版供应链与维护成本低。
6. **可演进为标准**：未来可建立 `chaos scenario` 文件格式、兼容矩阵和第三方插件韧性认证，形成生态基础设施心智。

## 5. 本仓库的 MVP 边界

已实现：

- `deny`：前置拒绝。
- `error`：不调用 body，返回带 `CHAOS_INJECTED` 的结构化错误。
- `delay`：可被上游 signal 取消的延迟。
- `abort`：派生 signal 截止取消，结果归一为 `CHAOS_ABORTED`。
- `block`：工具执行后阻断结果。
- tool glob、参数正则、root/nested 过滤。
- `afterMatches` / `every` / `maxInjections`。
- seed + 稳定参数 JSON 的确定性 probability sampling。
- dry-run 与真实注入使用同一触发预算。
- `tool-chaos/decision` 事件。
- 默认关闭、默认 dry-run、全局 `*` 二次确认。
- 25 个引擎、适配器、CLI、reporter 与安装流程自动化测试。

未实现，作为后续 release gate：

- 真实 DSH consumer 的安装、profile 激活和 `ctx.tools.execute()` 端到端测试。
- 场景文件热加载与运行时控制面。
- JUnit/OTel 报告器。
- 并发场景的跨调用协调，例如“前 3 个成功，第 4 个失败，之后恢复”。
- 对非协作工具的进程级硬超时；普通同进程插件不具备该能力。

## 6. 第二、第三方向如何差异化

### Tool contract fuzzer

不要重复 `dsh-plugin-check` 的静态清单/构建检查。应读取 `ctx.tools.schemas()`，自动生成边界参数、非法 JSON、取消、并发与输出契约测试，并产出可提交到插件仓库的 corpus。

### Secret-output DLP

不要再做一个泛化 guardrail。应专注于本地确定性秘密检测、canonical value 与 durable log 双重清洗、trajectory 分享前净化，并针对 OpenGuardrails README 中“默认 tool_result detector 能力有限”的已知缺口提供可组合 detector。

### Plugin lock

必须诚实地做成混合产品：`dsh-plugin-lock add <spec>` 在 pnpm 安装之前解析和审计，运行时插件只验证已激活 profile 是否与 lock manifest 一致。普通插件无法透明截获 `dsh plugin add` 的安装脚本阶段。

## 7. 来源

官方：

- https://github.com/deepseek-ai/deepseek-harness
- https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/01-first-plugin.md
- https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/tools.md
- https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/cli/src/plugin.ts
- https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/core/tools/package.json

生态与抽检：

- https://github.com/topics/dsh-plugin
- https://github.com/AdamPlatin123/awesome-dsh-plugins
- https://github.com/omdsh-dev/plugin-template
- https://github.com/omdsh-dev/dsh-plugin-check
- https://github.com/omdsh-dev/dsh-security-audit
- https://github.com/openguardrails/openguardrails/tree/main/integrations/agent/dsh

## 8. 结论

首发不应再做“又一个浏览器、记忆、工作流或泛安全插件”。应抢占 **DSH Reliability / Chaos Engineering** 这个开发者基础设施类别，并用真实 DSH consumer 测试、稳定的 scenario 格式和公开兼容矩阵建立影响力。
