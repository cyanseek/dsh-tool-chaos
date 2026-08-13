# 发布与影响力行动清单

目标不是只把代码放上 GitHub，而是让 `dsh-tool-chaos` 成为 DSH 插件作者测试失败路径时首先想到的公共基础设施。

## Release gate 0：身份与仓库

在发布前替换/补充 `package.json` 的 author、repository、bugs、homepage 字段。然后：

```bash
git init
git status --short
git add -- <reviewed-public-files>
git diff --cached --check
git commit -m "feat: deterministic tool chaos testing for DeepSeek Harness"
gh repo create dsh-tool-chaos --public --source=. --remote=origin --push
gh repo edit --add-topic dsh-plugin --add-topic deepseek-harness --add-topic chaos-engineering --add-topic fault-injection
```

仓库 About 建议：

> Deterministic fault injection for DeepSeek Harness tools — test retries, timeouts, cancellation, policy and Code Mode in CI.

## Release gate 1：真实 DSH consumer

在一个干净目录验证，不要只在插件仓库内依赖 build-only shims：

```bash
mkdir ../dsh-tool-chaos-consumer
cd ../dsh-tool-chaos-consumer
npm init -y
npm install @deepseek-ai/dsh@0.1.0-rc.6 ../dsh-tool-chaos/dsh-tool-chaos-0.1.0-next.0.tgz
```

验收条件：

1. 包能被真实 peer declarations 类型检查。
2. `dsh plugin --profile headless add ../dsh-tool-chaos` 成功。
3. `dsh --profile headless --dump-config` 出现 `tool-chaos` row。
4. dry-run 事件可观察且调用不受影响。
5. `error` 能被一个 retry wrapper 识别为 `CHAOS_INJECTED`。
6. `abort` 的下游 tool 能看到 signal，插件恢复上游 signal。
7. Code Mode 子调用能被 `scope: nested` 命中。

真实 registry 验证位于 `tests/real-dsh.test.mjs`；完整 profile/headless consumer 继续作为发布前门禁执行。

## Release gate 2：npm next 标签

先验证名称：

```bash
npm view dsh-tool-chaos version
npm pack --dry-run
npm publish --access public --tag next
```

确认真实 consumer 后再把 `next` 提升为 `latest`。不要在尚未跑真实 DSH 时宣称“fully compatible”。

## 首发内容资产

### GitHub README 首屏

首屏只回答四件事：

1. 解决什么：DSH 失败路径没有稳定测试输入。
2. 为什么可信：固定 seed、路由 error code、15+ tests、真实 consumer matrix。
3. 三行安装。
4. 一个 20 行以内的 retry/timeout 示例。

### 演示素材

录制同一个 headless 任务运行三次：

- baseline：成功；
- dry-run：输出相同，出现 decision event；
- enabled：第二次 GitHub tool call 固定失败，Agent 重试后恢复。

演示必须显示相同 `fingerprint`，这是“确定性”最有传播力的证据。

### Discussions 发布稿（英文）

**Title**

> dsh-tool-chaos: deterministic failure injection for tool retries, timeouts and Code Mode

**Body**

> I built a small external Cordis plugin that turns DSH tool failures into deterministic CI inputs. It hooks the documented pre/around/post tool pipeline and can inject deny, structured error, abort-aware delay, cooperative abort, or post-result block. The safe default is disabled + dry-run, and the same seed/rules/call sequence produces the same decision fingerprint. I am looking for two kinds of feedback: missing failure modes and real plugins that want a shared resilience scenario corpus.

附：安装命令、一个 YAML 场景、测试矩阵、明确的 developer-preview 兼容范围。

### 中文发布稿

> 我做了一个 DSH 工具流水线的确定性故障注入插件，用固定 seed 在 CI 中稳定复现拒绝、结构化错误、延迟、协作取消和结果阻断。它不是随机破坏工具，而是让 retry/timeout/approval/policy/Code Mode 插件有共同失败样本。默认关闭且默认 dry-run。现在征集两类反馈：还缺哪些失败模式，以及哪些插件愿意接入共享韧性场景库。

## 生态分发

- GitHub topics：`dsh-plugin`、`deepseek-harness`、`chaos-engineering`、`fault-injection`。
- 在官方 GitHub Discussions 发 Show & Tell；官方仓库引导反馈到 Discussions。
- 向 `awesome-dsh-plugins` 和其它高质量目录提交收录，附真实 consumer 证据，而不是只提交仓库链接。
- 在 README 加 `Compatibility` 表，固定 DSH 包版本、Node 版本和测试日期。
- 邀请 retry、timeout、policy、replay、eval 插件作者贡献 scenario；这比面向普通用户泛宣传更容易形成网络效应。

## 后续产品阶梯

### 0.2：Scenario files

- 独立 `chaos.scenario.yml`。
- schema + linter。
- 场景 ID 与结果摘要。
- preset：flaky network、slow filesystem、approval denied、nested cancellation。

### 0.3：Reporting

- JSON Lines / JUnit 报告器。
- OTel span attributes。
- 每条规则 matched / eligible / triggered / recovered 统计。

### 0.4：Resilience certification

- 公共 scenario corpus。
- 针对 retry/timeout/policy 插件的兼容矩阵。
- 徽章只代表某版本通过某 corpus，不做宽泛“安全”声明。

## 不做的事

- 不把生产环境默认打开。
- 不使用不受 seed 控制的随机数。
- 不修改工具参数，因为参数已经进入日志/展示契约。
- 不声称同进程插件可以硬杀死忽略 signal 的工具。
- 不与通用安全/审批插件争夺同一定位；本项目是测试基础设施。
