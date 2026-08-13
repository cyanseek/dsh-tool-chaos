# DSH Tool Chaos — Codex plugin

This skill-only Codex plugin turns natural-language resilience requirements into isolated DeepSeek Harness fault-injection experiments.

Install through the repository marketplace during development:

```bash
codex plugin marketplace add /absolute/path/to/dsh-tool-chaos
codex plugin add dsh-tool-chaos@dsh-tool-chaos
```

The recommended end-user path is more robust because it also installs a standalone Agent Skill fallback:

```bash
npx -y dsh-tool-chaos setup --codex
```

Start a new Codex thread and invoke `$dsh-chaos-test`.
