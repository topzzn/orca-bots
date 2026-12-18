# Getting Started

[中文快速开始](zh-CN/getting-started.md)

## Prerequisites

- Node.js 22 or newer (no third-party packages are needed).
- Git.
- Optional: Orca 1.4.x for native bot seeding and bot-to-bot orchestration.

## 1. Verify the repository

```bash
node --version
npm run ci
node bin/orca-bots.mjs validate
node bin/orca-bots.mjs task check examples/sample-task
```

Expected output includes:

```text
build check passed: 55 generated files match manifests
Validation passed: 27 bots, 7 workflows, 24 sources
Task check passed: examples/sample-task
```

`npm run ci` runs generated-file drift checks, schema and cross-reference
validation and the Node test suite.

## 2. Try a bot directly (portable core)

Every bot has a generated loadable skill:

```text
bots/product-manager/skills/product-manager/SKILL.md
```

Copy that `product-manager` directory into your Agent Skills compatible skills
folder, or point your agent at the file directly. Load `ROLE.md` when you need
the full role charter and contracts.

The skill instructs the bot to:

1. read the task brief and declared inputs;
2. ask one focused question or hand off upstream when required input is missing;
3. write artifacts under `.orca-bots/tasks/<task-id>/`;
4. stop at approval and human-only gates; and
5. create a handoff packet for the next role.

The complete file protocol is in
[artifacts-and-handoffs.md](artifacts-and-handoffs.md).

## 3. Start a task workspace

A minimal task directory follows this layout:

```text
<project>/
  .orca-bots/tasks/<task-id>/
    task.json
    artifacts/<artifact-id>/
      meta.json
      content.md
    handoffs/<handoff-id>.json
    approvals/<approval-id>.json
```

Copy the structure from `examples/sample-task/` as a starting point, or write
the JSON files with your agent using the schemas in `schemas/`. Validate with:

```bash
node bin/orca-bots.mjs task check .orca-bots/tasks/<task-id>
```

`task check` verifies IDs, schemas, required Markdown sections, referenced
artifacts, approval consistency and strict-trigger rules.

## 4. Pick a workflow only when composition helps

Workflow templates live in `workflows/`:

| Template | Use when |
| --- | --- |
| `new-product-0-to-1` | Greenfield product or major new line |
| `feature-iteration` | Scoped feature on an existing product |
| `bugfix` | Reproduce, fix, review and verify a defect |
| `incident-response` | Active incident and blameless postmortem |
| `security-audit` | Authorized threat model and security assessment |
| `compliance-review` | Legal, privacy and regulatory obligations |
| `presales-solution` | Qualified opportunity and approval-aware proposal |

Single bot calls remain valid. A workflow template lists owners, dependencies,
artifacts and gates; the product manager and delivery manager apply it with
human judgment rather than mechanically forcing irrelevant roles.

## 5. Use Orca native bots

Native Orca bots are created by the owner inside Orca. orca-bots seeds existing
bot homes:

```bash
# 1. Inspect matches and creation hints
node bin/orca-bots.mjs orca plan

# 2. Create an unmatched bot in Orca (GUI, or ask an existing Orca bot to
#    propose it using the offer command printed by plan), then seed:
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --force

# 3. Verify registration, description and install completeness
orca bot list
node bin/orca-bots.mjs orca seed --all --force
node bin/orca-bots.mjs orca verify --live --json
```

Seeding writes `SOUL.md`, `skills/<id>/SKILL.md` and a bundled
`skills/<id>/references/` protocol pack (schemas, workspace guide, config and
workflow templates). `--dry-run` previews conflicts without writing. See
[orca-adapter.md](orca-adapter.md) for what is written, backups, limits and
Orca coordination commands.

## 6. Run scenario evaluations

The built-in runner executes an external agent command and checks the task
protocol it leaves behind:

```bash
node bin/orca-bots.mjs eval run --bot product-manager \
  --case normal-deliverable \
  --command 'node /path/to/your-agent-runner.mjs'
```

The runner stages the role skill and protocol references in a temporary
workspace and sets `ORCA_BOTS_EVAL_PROMPT`, `ORCA_BOTS_EVAL_CONTEXT_FILE`,
`ORCA_BOTS_TASK_DIR`, `ORCA_BOTS_EVAL_SKILL_DIR` and related environment
variables; it does not expose the expected answer or repository root. It
asserts the expected outcome/status, artifact sections, handoff and pending
approval records, then prints JSON with rubric items for manual or judge
review. End-to-end benchmarks run through
`node bin/orca-bots.mjs benchmark run --id bugfix --command '<agent command>'`.
See [evaluation.md](evaluation.md).

## Next steps

- Browse generated role charters in [roles.md](roles.md).
- Understand coordination in [orchestration.md](orchestration.md).
- Review permissions in [permissions.md](permissions.md) and profiles in
  [profiles.md](profiles.md).
- Review source provenance in [sources.md](sources.md).
