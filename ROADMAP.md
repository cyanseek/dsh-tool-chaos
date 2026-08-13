# Roadmap

## 0.1 — Prove the primitive

- deterministic `deny`, `error`, `delay`, `abort`, and `block` actions;
- root/nested targeting;
- safe bundle defaults;
- decision JSONL reporter;
- machine-readable CLI;
- versioned JSON Schema for scenarios and CLI reports;
- Codex skill-only plugin;
- baseline/dry-run/experiment reports;
- real DSH consumer smoke matrix.

## 0.2 — Make CI the default

- backward-compatibility fixtures and schema migration checks;
- JUnit output;
- GitHub Action wrapper;
- scenario fixtures for retry, timeout, blocked result, and Code Mode;
- artifact retention and diffing;
- `dsh-chaos verified` badge specification.

## 0.3 — Ecosystem contract

- plugin-author conformance kit;
- public compatibility dashboard;
- reusable recovery-oracle SDK;
- scenario registry and contribution review;
- adapter examples for other agent harnesses without weakening DSH-native semantics.

## Later, only with demand

- local HTTP/MCP control plane;
- Web UI experiment builder;
- multi-fault workflows and schedules;
- distributed/remote workers.

The project will not add production infrastructure chaos merely to expand scope. Its core is DSH tool-pipeline resilience.
