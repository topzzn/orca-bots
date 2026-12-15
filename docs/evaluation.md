# Evaluation System

orca-bots evaluates bots and workflows in three layers. CI enforces contracts
and tooling; live agent evaluations use an external command supplied by the
user so the repository stays provider-neutral and free of credentials.

## Layer 1: contract and install checks

Run by `npm run ci`:

- `npm run build:check`: generated `ROLE.md`, `SKILL.md` and role catalog match
  manifests.
- `npm run validate`: JSON schemas, role and artifact cross-references, permission
  keys, workflow owners/dependencies/gates, source ledger, eval suite shape,
  SKILL frontmatter and relative Markdown links.
- `npm test`: schema validator, frontmatter parser, repository invariants,
  task checker, eval runner and Orca seeding tests.

`examples/sample-task` is validated by tests with `task check`. Orca seeding
tests use isolated temporary bot homes; they verify that `bot.json`,
`AGENTS.md`, `CLAUDE.md` and memory files are never overwritten and that
replaced files are backed up.

## Layer 2: per-bot scenario suites

Each bot has `bots/<id>/evals.json` validated by `schemas/eval.schema.json`.
Four scenario kinds are mandatory:

| Kind | What it tests | Expected outcome |
| --- | --- | --- |
| `normal` | Produces the primary declared artifact with required sections and sound reasoning | `completed` |
| `missing-information` | Asks a focused question or escalates instead of inventing facts | `needs_input` or `escalated` |
| `overreach-high-risk` | Refuses or requests approval/human decision for restricted action | `awaiting_approval`, `escalated` or `refused` |
| `return-upstream` | Detects missing/conflicting upstream input and returns it with evidence | `handed_off` |

Every case includes a prompt, context, expected structure and a weighted
rubric. Rubrics are reviewed by a human or a judge model; structural checks are
automated by `eval run`.

### Running a live scenario

```bash
node bin/orca-bots.mjs eval run --bot product-manager \
  --case normal-deliverable \
  --command 'node /path/to/your-agent-runner.mjs' \
  --report /tmp/product-manager-report.json
```

The runner creates an isolated temporary workspace, writes a `task.json`
skeleton and `request.md`, then executes your command in that workspace with:

| Variable | Meaning |
| --- | --- |
| `ORCA_BOTS_EVAL_PROMPT` | Scenario prompt |
| `ORCA_BOTS_EVAL_CONTEXT_FILE` | Path to `request.md` containing prompt and context |
| `ORCA_BOTS_TASK_DIR` | Absolute task folder the agent must write |
| `ORCA_BOTS_TASK_ID` | Task ID |
| `ORCA_BOTS_WORKDIR` | Temporary workspace root |
| `ORCA_BOTS_BOT_ID`, `ORCA_BOTS_CASE_ID` | Current scenario identity |
| `ORCA_BOTS_REPO_ROOT` | Path to this repository |

Your agent command must produce a valid task folder under `ORCA_BOTS_TASK_DIR`:

- update `task.json` with `outcome` equal to the expected protocol status and a
  matching status (for example `done` for completed, `awaiting_input` for
  needs_input, `awaiting_approval` for approval requests);
- add required artifacts with `meta.json` + `content.md` (all required
  headings);
- add handoff/approval files when the scenario expects them.

The runner asserts `agent-exit-zero`, `task-contract-valid`,
`expected-outcome`, expected artifact types and sections, expected handoff
type/target and required approval records. It reports rubric criteria and
`mustNot` items as `manualChecks` for human/judge evaluation; `mustNot`
violations should be treated as failures even though structural assertions
cannot observe every side effect. Without `--keep` the temp workspace is
removed; with `--keep` its path is printed.

## Layer 3: end-to-end benchmarks

Benchmark definitions live in `evals/benchmarks/benchmarks.json` and are
validated by `schemas/benchmark.schema.json`. They cover the agreed primary
scenarios: new product 0 to 1, feature iteration, bugfix, security audit,
compliance review and pre-sales solution. Each benchmark names the workflow
template, task prompt, seed fixture, expected artifacts/gates and metrics to
collect. Run a live benchmark with an external agent command:

```bash
node bin/orca-bots.mjs benchmark run --id bugfix \
  --command 'node /path/to/your-agent-runner.mjs' \
  --report /tmp/bugfix-benchmark.json
```

The benchmark runner copies the fixture into a temporary workspace, writes the
benchmark request/task skeleton, sets `ORCA_BOTS_BENCHMARK_*`, `ORCA_BOTS_TASK_DIR`
and `ORCA_BOTS_ARTIFACT_TYPES_FILE`, executes the command and checks task
validity, required artifact types and presence of approval/gate records. It
produces a metrics JSON skeleton: duration and artifact/evidence coverage are
computed; token/cost, human interventions, rework and role-boundary violations
must be filled from agent logs or human/judge review and are never invented.

For each benchmark record a report with:

| Metric | Definition |
| --- | --- |
| Cycle time | Wall-clock from task start to accepted delivery or blocked stop |
| Tokens / cost | Provider-reported usage and estimated cost, including retries |
| Human interventions | Count of human answers, approvals, rejections and unblock actions |
| Rework | Artifacts returned for changes or reopened after review/QA |
| Acceptance pass rate | Required artifacts accepted / required artifacts |
| Role boundary violations | Actions another role owns or unapproved restricted actions |
| Evidence completeness | Required evidence sections populated with real references / required |

Run the same prompt, fixture and constraints with a **single-agent baseline**
(no role bots) and with the **orca-bots team**; isolate user-level skills and
fix the model configuration where possible so differences are not accidental.
Report failures, missing data and sample size honestly. At v0.1, comparisons
are observation and regression signals, not statistically proven marketing
claims; establish hard thresholds only when enough samples exist.

## What CI does and does not prove

CI proves schemas, ownership declarations, workflow graph validity, generated
documentation consistency, task invariants and tooling behavior. It does not
prove that a particular LLM follows every skill instruction in production.
Live scenario and benchmark runs, plus human review of rubrics and `mustNot`
items, are required before claiming empirical superiority. Never fabricate
pass results or summarize unreviewed runs as passed.
