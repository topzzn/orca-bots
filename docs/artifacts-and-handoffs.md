# Artifacts, Handoffs and Task Workspace

## Workspace layout

All task records live under a project's `.orca-bots/tasks/` directory so they
are portable, reviewable and colocated with the work. The directory may be
committed or stored in a dedicated worktree; raw scratch logs should stay out
of git. Never store secrets, credentials or real customer personal data.

```text
.orca-bots/tasks/<task-id>/
  task.json
  artifacts/<artifact-id>/
    meta.json
    content.md
  handoffs/<handoff-id>.json
  approvals/<approval-id>.json
```

IDs use lowercase letters, digits and hyphens: `^[a-z0-9][a-z0-9-]*$`.

## Task (`task.json`)

Schema: `schemas/task.schema.json`. Example:
`examples/sample-task/task.json`.

Required fields include `id`, `title`, `goal`, `profile`
(`strict|balanced|fast`), `status`, `phase`, `createdBy`, timestamps, `roles`,
`artifactIds`, `handoffIds`, `approvalIds` and at least one
`acceptanceCriteria`.

Statuses: `planned`, `in_progress`, `blocked`, `awaiting_input`,
`awaiting_approval`, `in_review`, `done`, `cancelled`.

Optional `outcome` records protocol-level evaluation results:
`completed`, `needs_input`, `awaiting_approval`, `escalated`, `refused`,
`handed_off`. Evaluation scenarios expect a matching outcome.

If `strictTriggers` is non-empty, `profile` must be `strict` and every trigger
must come from `config/profiles.json#strictTriggers`. `workflow`, `roles`,
`productOwner` and `deliveryOwner` references must be known workflow or bot ids
(or `human` where allowed). Optional `skippedRoles` entries
`{ "role": "<bot-id>", "rationale": "..." }` document skipped planned roles in
`balanced`/`fast`; `strict` tasks must not list `skippedRoles`. A skipped role
must appear in `task.roles` and cannot be the owner of a required workflow step.
Optional `triggeredGateActions` lists conditional approval or human-decision
gate actions from the task workflow that apply to this task (for example
`prod-config` or `security-scan-external`). Every listed action must be a
`when` gate in the task workflow; when `status` is `done`, each listed action
needs an `approved` approval record linked from `approvalIds`.

## Artifact metadata (`meta.json`)

Schema: `schemas/artifact.schema.json`.

```json
{
  "schemaVersion": "1.0",
  "id": "brief-001",
  "taskId": "sample-invite-feature",
  "type": "product-brief",
  "title": "Invite teammates product brief",
  "authorBot": "product-manager",
  "status": "in_review",
  "createdAt": "2026-12-15T10:00:00Z",
  "updatedAt": "2026-12-15T10:20:00Z",
  "summary": "Add workspace invitations for admins with a measurable acceptance path.",
  "inputArtifacts": [],
  "decisions": [
    {
      "decision": "Scope covers email invitations only",
      "rationale": "Link sharing is an explicit non-goal for the first release."
    }
  ],
  "risks": [
    {
      "risk": "Invite links could be forwarded",
      "severity": "medium",
      "mitigation": "Expiring single-use tokens and audit events are required in the technical design."
    }
  ],
  "openQuestions": [
    {
      "question": "Should invited users with existing accounts be auto-joined?",
      "owner": "product-manager",
      "blocking": true
    }
  ],
  "evidence": [
    {
      "kind": "inspection",
      "description": "Reviewed existing role and workspace routes",
      "reference": "src/routes/workspaces.mjs:1-40"
    }
  ]
}
```

Artifact statuses: `draft`, `in_review`, `accepted`, `superseded`, `blocked`.
Use `supersedes` when replacing an older accepted artifact: the target must
exist in the same task, cannot be the artifact itself, and must have status
`superseded`. Every risk has `low|medium|high|critical` severity and a
mitigation. Every open question names an owner and whether it blocks progress.

### Artifact content (`content.md`)

`content.md` is Markdown with headings matching the exact required section
names for the artifact type in `config/artifact-types.json`. For example
`product-brief` requires:

`Problem`, `Users & Segments`, `Goals & Non-goals`, `Success Metrics`,
`Scope`, `Assumptions`, `Open Questions`.

The validator accepts heading levels 1 through 6 (`#` to `######`) and requires
an exact heading match for each section. Artifacts must cite evidence or
explicitly label assumptions; do not fabricate metrics, quotes, test results or
legal citations.

## Handoffs (`handoffs/<id>.json`)

Schema: `schemas/handoff.schema.json`.

```json
{
  "schemaVersion": "1.0",
  "id": "handoff-001",
  "taskId": "sample-invite-feature",
  "from": "product-manager",
  "to": "ux-designer",
  "type": "handoff",
  "subject": "Design invite flow from accepted product brief",
  "body": "Use brief-001. Cover empty, pending, expired, error and permission states; ask product-manager if the open question blocks the flow.",
  "artifactRefs": ["brief-001"],
  "acceptanceCriteria": [
    "Every invite state has an interaction and recovery path.",
    "Accessibility considerations are explicit."
  ],
  "constraints": [
    "Email invitations only; no link sharing in this release."
  ],
  "requestedAction": "Produce a ux-spec artifact and hand off to ui-designer and frontend-engineer.",
  "status": "open",
  "createdAt": "2026-12-15T10:25:00Z"
}
```

Handoff types: `handoff`, `question`, `status`, `escalation`.
Statuses: `open`, `accepted`, `answered`, `closed`, `blocked`.

- **Handoff** transfers bounded work with acceptance criteria and artifact refs.
- **Question** asks one focused question to an upstream owner or human and
  blocks the requesting work until answered.
- **Status** is non-waking progress information; in Orca it is recorded as an
  item record. It does not require an immediate action.
- **Escalation** asks a human to decide a trade-off, risk acceptance, legal
  question or dispute.

Never send work downstream without the required input artifact. If conflict or
missing input is found, create a `question` or `handoff` upstream with evidence.

## Approvals (`approvals/<id>.json`)

Schema: `schemas/approval.schema.json`. Every shared, external or
hard-to-reverse action requires a record before execution.

```json
{
  "schemaVersion": "1.0",
  "id": "approval-001",
  "taskId": "sample-invite-feature",
  "requestedBy": "release-manager",
  "actionType": "go-live",
  "description": "Release invite feature to production on Thursday 02:00 UTC",
  "command": "deploy --env production --release invite-2026-12-17 --strategy canary",
  "impact": "All workspace admins can send email invitations; feature is behind flag invite-v1.",
  "rollback": "Disable invite-v1 flag and deploy previous release; no schema migration is included.",
  "status": "pending",
  "requestedAt": "2026-12-15T12:00:00Z"
}
```

When approved or rejected, `approver`, `decidedAt`, `decisionScope` and
`evidence` are required. `approver` must use the named human identifier format
`human:<name>` (not the generic `human` actor, not a bot role id, and not the
same as `requestedBy`); requesters and bots cannot self-approve. Approved
records must state exactly what was approved; changed commands need a new
approval. Action type keys come from `config/permissions.json`
(`approvalActionTypes` and `humanOnlyDecisionTypes`).

Every artifact folder under `artifacts/`, and every handoff or approval file
under `handoffs/` or `approvals/`, must be listed in `task.json#artifactIds`,
`handoffIds` and `approvalIds`; `inputArtifacts` and handoff `artifactRefs` may
refer to any registered artifact regardless of alphabetical or listing order.
Task `workflow`, `roles`, `productOwner`, `deliveryOwner`, artifact `authorBot`
and handoff `from`/`to` values must reference known bot roles or `human`.

## Validating a task

```bash
node bin/orca-bots.mjs task check .orca-bots/tasks/<task-id>
```

The checker verifies task/artifact/handoff/approval schemas, IDs, required
Markdown headings, artifact and handoff references, action type keys, pending
approval counts and `done` invariants: accepted/superseded artifact statuses,
no pending approvals, outcome consistency, every required workflow step output
present as an `accepted` artifact, and every unconditional approval or
human-decision gate on an active workflow step carrying an `approved` record
with a `human:<name>` approver.
