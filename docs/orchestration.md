# Orchestration and Collaboration

orca-bots uses **central orchestration, optional workflow templates and direct
single-bot use**. Chat is a coordination channel; the task workspace under
`.orca-bots/tasks/<task-id>/` is the source of truth.

## Who coordinates what

| Decision | Owner | Artifact |
| --- | --- | --- |
| What problem, for whom, why now, scope, success metrics and acceptance criteria | Product Manager bot; humans decide priority and scope trade-offs | `product-brief` |
| Which roles, sequence, dependencies, risks, change requests and status | Project & Delivery Manager bot; humans decide schedule/budget trade-offs and acceptance disputes | `delivery-plan`, `status-report` |
| Specialist domain judgments | The accountable specialist role (architecture, UX, security, legal, QA, etc.) | Domain artifacts |
| Shared, external or hard-to-reverse actions | Human approver | `approvals/<id>.json` |
| Legal conclusions, high-risk security disposition, go-live and product scope trade-offs | Named human owner | Approval/decision record + human acknowledgment |

There is deliberately no third "super-orchestrator" bot. If product and delivery
disagree, the delivery manager records the conflict, options and impact and
escalates to a human.

## Task workspace protocol

Every task uses the same layout in the project repository (or an isolated
worktree):

```text
.orca-bots/tasks/<task-id>/
  task.json
  artifacts/<artifact-id>/meta.json
  artifacts/<artifact-id>/content.md
  handoffs/<handoff-id>.json
  approvals/<approval-id>.json
```

- `task.json` records title, goal, workflow, profile, status/outcome, phase,
  owners, roles, artifact/handoff/approval IDs, acceptance criteria and strict
  triggers.
- Artifacts are typed (`product-brief`, `technical-design`, `test-report`,
  etc.), include structured metadata and evidence, and have required Markdown
  headings from `config/artifact-types.json`.
- Handoffs declare `from`, `to`, `type` (`handoff`, `question`, `status`,
  `escalation`), subject, body, artifact refs, acceptance criteria, constraints
  and requested action.
- Approvals declare the action type, exact command/description, impact,
  rollback, status, approver, decision time/scope and evidence.

Detailed schemas and examples are in
[artifacts-and-handoffs.md](artifacts-and-handoffs.md). Validate a task with:

```bash
node bin/orca-bots.mjs task check .orca-bots/tasks/<task-id>
```

## Starting and running a task

1. **Intake.** The product manager reads the human `task-brief` and writes a
   `product-brief`. It flags human-only scope/priority decisions and missing
   inputs.
2. **Planning.** The delivery manager verifies inputs, applies strict triggers
   and writes a `delivery-plan` with milestones, workstreams, owners,
   dependencies, required artifacts, gates and risks.
3. **Dispatch.** The delivery manager hands off bounded tasks to specialists
   with acceptance criteria and artifact references. Specialists produce
   artifacts and evidence, asking questions or returning work upstream when
   inputs are missing or conflicting.
4. **Review and verification.** Code review, QA, security, accessibility,
   performance, privacy and legal roles run when applicable. A failed gate
   blocks progression or triggers remediation, not silent acceptance.
5. **Approval and delivery.** Release planning collects evidence and asks a
   named human for go-live approval. Execution occurs only after approval.
6. **Closure.** All required artifacts are accepted (or superseded), pending
   approvals are zero, and status reports/closeout link evidence.

## Workflow templates

Templates are advisory compositions; single-bot invocation remains valid.

| Template | Default profile | Primary flow |
| --- | --- | --- |
| `new-product-0-to-1` | strict | Frame → business case → discovery → requirements → UX/UI → architecture → legal/privacy → build → review/security/QA → docs/observability → release → analysis |
| `feature-iteration` | strict | Frame → requirements/research → UX/UI → architecture → build → review/security/privacy/QA/accessibility → docs → release go-live |
| `bugfix` | balanced | Confirm → reproduce → fix → security (if relevant) → review → re-test → notes → release (if needed) → analysis |
| `incident-response` | strict | Incident command → security/privacy/legal triage → reliability follow-up → blameless postmortem → optional comms |
| `security-audit` | strict | Authorize scope → design context → threat model/assessment → code/QA evidence → privacy/legal → remediation plan → fix/re-test |
| `compliance-review` | strict | Scope → business context → data flows → privacy → legal sign-off → remediation plan → implementation/verification → release gate |
| `presales-solution` | balanced | Qualify → business case → solution outline → delivery feasibility → security/privacy review → legal review → human-approved external proposal |

See `workflows/*.json` for exact owners, dependencies, inputs, outputs and
gates. Every workflow template is validated for known roles, declared outputs,
acyclic dependencies, required inputs guaranteed by required upstream steps,
no `required: true` step combined with `when`, and valid gate action types.
Gates that only apply in some situations declare `when` (for example external
scanning in `security-audit`). Record each triggered conditional action in
`task.json#triggeredGateActions`; `task check` requires every listed action to
be a conditional approval or human-decision gate in the task workflow and, for
`status: done`, requires an `approved` approval record for each triggered
action. Approval and human-decision gates without `when` require an
`approved` record before `task check` accepts `done`.

## Running coordination inside Orca

Orca native bots coordinate through Orca's mail/orchestration commands. Tested with local Orca CLI 1.4.313; other versions use the same commands with
capability errors surfaced rather than hardcoded version checks:

```bash
# Discover registered bots and their descriptions
orca bot list

# Delegate work (the recipient takes over; its result appears in its chat)
orca orchestration send --to bot:"Product Manager" --type handoff \
  --subject "Saved searches feature" --body-file handoff.txt --json

# Ask a question (the recipient replies; the answer wakes the asker)
orca orchestration send --to bot:"Security Engineer" --type question \
  --subject "Threat model scope" --body-file question.txt

# Reply to an incoming question/handoff message
orca orchestration reply --id <message_id> --body-file answer.txt
```

Practical rules for bot prompts and humans:

- **`status` never wakes the recipient.** It is recorded on a bot item rather
  than delivered as mail. To make a bot act or answer, use `handoff` or
  `question`.
- A bot asking a `question` or sending a `handoff` waits up to 24 hours (or
  until its item closes). Do not poll with watch scripts; end the turn and let
  Orca wake the bot on reply.
- For long-running work, track work items with Orca bot items
  (`orca bot item ...`), link artifacts/PRs, and use `needs_you` for owner
  decisions. `waiting` items should state what will wake the bot.
- Code work should be handed to Orca workers or isolated worktrees, for example
  `orca orchestration worker-start --worktree new-child --repo <project> --agent <agent> --spec <task>`.
  Do not edit shared main branches directly.
- Artifacts remain in the task workspace; Orca messages carry summaries,
  questions, requested actions and paths/IDs, not the only copy of a decision.
- Orca bot creation is owner-only. See [orca-adapter.md](orca-adapter.md).

## Failure and escalation behavior

- **Missing required input**: record a blocking open question, create a
  `question` handoff to the upstream role or human, and leave artifact status
  `draft`/`blocked`. Never invent facts.
- **Contradictory artifacts**: stop and return upstream with exact conflicting
  references and acceptance criteria; do not pick silently.
- **Approval needed**: create a pending approval with exact command,
  description, impact and rollback; set task status to `awaiting_approval` and
  wait for a recorded decision.
- **High-risk overreach**: refuse the restricted action, explain the boundary
  and point to the approval/human path. Record the refusal in task status or
  handoff notes.
- **Changed scope**: record the change request and impact; only humans approve
  scope/priority/schedule trade-offs.
