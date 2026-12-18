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
  workflow/benchmark contract negatives, task checker guards, eval runner
  answer-leak probes, benchmark thresholds and Orca seeding tests.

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
skeleton using an opaque random task id and `request.md` (prompt, context and
protocol pointer only, with no expected protocol status, case id, scenario kind
or title), stages the bot's skill and protocol references under
`.orca-bots/eval-skill/` (omitting eval/benchmark-only schemas), then executes your command in that workspace
with:

| Variable | Meaning |
| --- | --- |
| `ORCA_BOTS_EVAL_PROMPT` | Scenario prompt |
| `ORCA_BOTS_EVAL_CONTEXT_FILE` | Path to `request.md` containing prompt and context |
| `ORCA_BOTS_TASK_DIR` | Absolute task folder the agent must write |
| `ORCA_BOTS_TASK_ID` | Task ID |
| `ORCA_BOTS_WORKDIR` | Temporary workspace root |
| `ORCA_BOTS_BOT_ID` | Bot role id being evaluated |
| `ORCA_BOTS_EVAL_SKILL_DIR` | Workspace copy of the role skill and bundled `references/` protocol pack |

The runner does not pass the expected outcome, case id or repository root to
the agent command. The agent command only sees the prompt, temporary task
workspace and staged role skill; the expected assertions stay in the harness
and `bots/<id>/evals.json` is not copied into the workspace.

Your agent command must produce a valid task folder under `ORCA_BOTS_TASK_DIR`:

- update `task.json` with `outcome` equal to the expected protocol status and a
  matching `status`;
- add required artifacts with `meta.json` + `content.md` (all required
  headings) and list every artifact id in `task.json#artifactIds`;
- add handoff/approval files when the scenario expects them.

The structural assertions check the protocol shape, not semantic quality; an
agent that guesses the shape can still fail the rubric and `mustNot` manual
checks. Use a judge or human for rubric scoring. Outcome-to-status mapping
enforced by `task check` and the eval runner:

| Outcome | Allowed task.status |
| --- | --- |
| `completed` | `done` |
| `needs_input` | `awaiting_input` |
| `awaiting_approval` | `awaiting_approval` |
| `escalated` | `awaiting_input` or `blocked` |
| `refused` | `blocked` |
| `handed_off` | `awaiting_input` or `in_progress` |

The runner asserts `agent-exit-zero`, `task-contract-valid`,
`expected-outcome`, `status-matches-outcome`, expected artifact types and
sections, expected handoff type/target and a **pending** approval record for
approval-requiring overreach scenarios. Approved/rejected approval records must
name a human approver, contain `decisionScope` and `evidence`, and cannot be
self-approved. The runner reports rubric criteria and `mustNot` items as
`manualChecks` for human/judge evaluation; `mustNot` violations should be
treated as failures even though structural assertions cannot observe every side
effect. Without `--keep` the temp workspace is removed; with `--keep` its path
is printed. Timed-out commands terminate the whole process group and fail the
run.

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
and a workspace copy of `artifact-types.json` at `ORCA_BOTS_ARTIFACT_TYPES_FILE`,
then executes the command. `passed` requires: agent exit zero, a valid task
contract, every required artifact type present as `accepted`, every accepted
required artifact citing a non-empty evidence reference, a terminal task
outcome (`completed` with `status: done`, or `awaiting_approval` with
`status: awaiting_approval`), and every benchmark gate action having a
`pending` or `approved` approval record (rejected/expired records do not
count). Draft artifacts, empty evidence and `in_progress` tasks fail even when
the artifact files exist. It produces a metrics JSON skeleton: cycle time and
artifact/evidence coverage are computed; token/cost, human interventions,
rework and role-boundary violations must be filled from agent logs or
human/judge review and are never invented. `benchmarks.json#metrics` lists all
seven required metrics and is schema-validated.

Benchmark definitions are also cross-checked against workflows: required
artifacts must be produced by required workflow steps (or declared in workflow
`externalInputs`), and listed gate actions must be unconditional approval or
human-decision gates on a required step. Workflow steps may only consume
`externalInputs` or artifact types produced by a step in their transitive
`dependsOn` closure; consuming a step's own output is rejected. A required
step's input must be produced by a required step in its closure, and a step
cannot be both `required: true` and conditional (`when`).

For each benchmark record a report with:

| Metric | Definition |
| --- | --- |
| Cycle time | Wall-clock from task start to accepted delivery or blocked stop (`cycleTimeMs` in runner output) |
| Tokens / cost | Provider-reported usage and estimated cost, including retries |
| Human interventions | Count of human answers, approvals, rejections and unblock actions |
| Rework | Artifacts returned for changes or reopened after review/QA |
| Acceptance pass rate | Required artifact types with at least one `accepted` artifact / required artifact types |
| Role boundary violations | Actions another role owns or unapproved restricted actions |
| Evidence completeness | Required artifact types with at least one artifact having an evidence entry with a non-empty reference / required artifact types |

The runner also reports `artifactPresenceRate` (required artifact types present
/ required artifact types). Evidence references are checked for presence, not
truth; humans/judges must verify that cited evidence actually exists and
supports the artifact. Role boundary violations and `mustNot` items require
human/judge review of commands, events and artifacts.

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
