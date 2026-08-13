# User journey and friction audit

## Discovery

A user usually starts with a problem, not a package name:

- “How do I test DSH retry behavior?”
- “DeepSeek Harness timeout cancellation test.”
- “DSH Code Mode nested tool failure.”
- “Agent fault injection plugin.”
- “DSH resilience CI.”

Discovery assets must therefore include:

- npm keywords and GitHub topics matching those phrases;
- README wording that leads with the user question;
- examples named after outcomes (`retry`, `timeout`, `nested`, `result-block`);
- a Codex plugin listing with three concrete default prompts;
- cross-links from DSH plugin catalogs and awesome lists;
- release posts containing a copy-paste experiment, not only architecture prose.

## Ideal first-use flow

| Step | User action | Agent/tool action | Human questions |
|---|---|---|---:|
| Find | search and open repository/npm | clear positioning and 60-second path | 0 |
| Install | run `npx -y dsh-tool-chaos setup --codex` | doctor, isolated profile, bundle verification, plugin + fallback Skill | 0 unless auth/install policy blocks |
| State need | one natural-language sentence | inspect repo, infer tool/oracle, create run | 0 normally |
| Preview | none | baseline and deterministic dry-run | 0 |
| Inject | none after safety gate | real one-shot injection | 0 |
| Review | open `report.md` | JSON/Markdown evidence + reproduction | 0 |
| Clean | none | remove only disposable resources; preserve evidence | 0 |

## Valid human interaction

One concise question is justified only when:

- DSH/Codex/model authentication requires the user's action;
- the user explicitly named a production/shared target;
- multiple possible recovery outcomes have materially different safety/business meaning and repository evidence cannot resolve them;
- an irreversible external action requires approval.

Questions about paths, profile names, seeds, report directories, preset selection, or commands indicate a workflow defect and should be automated.

## Output experience

The user receives:

1. final PASS/FAIL/INCONCLUSIVE;
2. protected need and recovery oracle;
3. exact injected fault;
4. decisive events and assertion results;
5. JSON and Markdown artifact paths;
6. one-command reproduction;
7. cleanup state and limitations.

Raw logs stay out of the primary response unless requested.

## Current friction

- A real DSH model run may require existing model credentials.
- DSH is pre-stable; exact compatibility must be tested.
- npm/Codex directory discovery starts only after publication and listing submissions.
- Local Codex marketplace behavior has changed rapidly, so setup also installs a standalone Skill fallback.

These are surfaced honestly rather than hidden behind a “one-click” claim.
