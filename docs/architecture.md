# Architecture

[中文架构说明](zh-CN/architecture.md)

## Problem and design goals

AI agents can produce code and documents, but R&D delivery fails when roles,
records and authority boundaries are implicit. orca-bots is built from four
first-principles requirements:

1. **One accountable owner per outcome.** Each role owns concrete outputs and
   explicitly does not own neighboring concerns.
2. **Files, not chat, are the source of truth.** Artifacts, handoffs and
   approvals are versioned, schema-validated files that survive sessions and
   can be reviewed by humans or automated checks.
3. **Authority is explicit.** Reversible local work is separated from shared
   actions requiring approval and decisions only a named human may make.
4. **Portable rules, thin runtime adapters.** Role logic and contracts do not
   depend on a single agent host. Orca is the first-class runtime because its
   native bots, workspaces and messaging map cleanly to the model.

## Layers

```mermaid
flowchart TB
    subgraph Core["Portable core"]
      M[Role manifests<br/>bots/*/manifest.json]
      D[Generated charters and skills<br/>ROLE.md + SKILL.md]
      C[Contracts and schemas<br/>config/*.json + schemas/*.json]
      W[Workflow templates<br/>workflows/*.json]
      V[Evaluation suites<br/>bots/*/evals.json]
      L[Source ledger<br/>sources/ledger.json]
    end

    subgraph Tools["Repository tooling"]
      B[build.mjs<br/>generate + drift check]
      VA[validate.mjs<br/>schemas + cross-references + links]
      CLI[orca-bots CLI<br/>task check + eval/benchmark run + orca seed]
    end

    subgraph Runtime["Runtime adapters"]
      ORCA[Orca native bot home<br/>SOUL.md + skills/<id>/SKILL.md]
      PORT[Portable Agent Skills host<br/>copy skills/<id>/SKILL.md]
    end

    subgraph Workspace["Project task workspace"]
      T[.orca-bots/tasks/task-id/<br/>task.json + artifacts + handoffs + approvals]
    end

    M --> B --> D
    M --> VA
    C --> VA
    W --> VA
    V --> VA
    L --> VA
    D --> ORCA
    D --> PORT
    C --> T
    ORCA --> T
    PORT --> T
    CLI --> T
```

### Portable core

- `bots/<id>/manifest.json` is the single source of truth for a role: identity,
  tier, category, lifecycle phases, activation, reporting, collaboration,
  responsibilities, boundaries, inputs, outputs, permissions, tools, model
  profile, method, handoff rules, escalation conditions, quality bar, failure
  modes and provenance.
- `tools/build.mjs` renders `ROLE.md` and `skills/<id>/SKILL.md` and the role
  catalog from manifests. CI rejects drift.
- `config/artifact-types.json` defines 36 artifact types and their required
  Markdown headings. Artifact metadata, handoffs, approvals, tasks, workflows
  and evaluation suites have JSON schemas in `schemas/`.

### Runtime adapters

- **Portable**: any agent host that loads `SKILL.md` directories can use the
  skills and the workspace file protocol.
- **Orca**: the adapter generates an editable `SOUL.md` and a real
  `skills/<id>/SKILL.md` directory for an existing Orca bot home. Orca owns
  `bot.json`, `AGENTS.md`, `CLAUDE.md`, memory and session links. The adapter
  never writes those or the Orca profile database. See
  [orca-adapter.md](orca-adapter.md).

## Task data flow

```mermaid
sequenceDiagram
    participant H as Human
    participant PM as Product Manager
    participant DM as Delivery Manager
    participant SP as Specialist
    participant WS as Task workspace

    H->>PM: task-brief / goal
    PM->>WS: product-brief (accepted/in_review)
    PM->>DM: handoff + product-brief
    DM->>WS: delivery-plan
    DM->>SP: handoff + acceptance criteria + constraints
    SP->>WS: artifact + evidence
    SP-->>DM: handoff/status (Orca mail or artifact)
    DM->>WS: status-report, risk/change records
    DM->>H: approval or human decision request
    H->>WS: approval record (decision, scope, evidence)
    DM-->>PM: delivery complete / gaps
    PM->>H: acceptance recommendation
```

1. The product manager bot converts a human request into a
   `product-brief` with goals, non-goals, success metrics, scope and acceptance.
2. The delivery manager bot creates a `delivery-plan` with milestones,
   dependencies, risks, gates and owners, forcing `strict` when any strict
   trigger applies.
3. Specialists consume declared artifacts and produce declared outputs under
   the task folder. Each artifact has `meta.json` (structured metadata and
   evidence) and `content.md` (required headings).
4. Handoffs carry explicit requested actions, constraints, acceptance criteria
   and artifact references. Missing inputs become questions or upstream return
   handoffs, never invented facts.
5. Approvals are separate JSON records for shared, external or hard-to-reverse
   actions. Human-only decisions stay with humans regardless of bot consensus.
6. When the task is `done`, `task check` enforces accepted/superseded artifact
   statuses and no pending approvals.

## Key decisions and rationale

### Central orchestration with advisory workflow templates

A single product manager bot frames the problem; a delivery manager bot plans
and tracks delivery. No extra meta-orchestrator bot is introduced. This
prevents ambiguous authority and keeps the two classic failure modes separate:
building the wrong thing versus failing to deliver the right thing. Workflow
templates are reference compositions, not mandatory pipelines.

### Portfolio-compatible roles

The role catalog uses a core + specialist structure. Core roles cover end-to-end
delivery for typical web products and services. Specialist roles cover domain
risks (AI/ML, data platform, infrastructure, performance, accessibility and
privacy compliance) and activate when triggers apply. Pre-sales, business
analysis, project/delivery management and legal compliance are formal roles.

### One artifact per owner responsibility

Each output maps to a concrete artifact type and required headings. Artifacts
store metadata separately from prose so schema validation, evidence linking and
change history stay deterministic. Statuses (`draft`, `in_review`, `accepted`,
`superseded`, `blocked`) prevent drafts from masquerading as accepted work.

### Strict defaults, proportional depth

`strict` is the default. `balanced` and `fast` reduce optional documentation and
review depth for low-risk work but never remove human approval gates or
non-negotiable quality checks. Defined high-risk triggers force `strict`.
Model guidance is provider-neutral: roles declare reasoning and context needs,
not specific model names.

### Source discipline and license hygiene

All role content is original. The ledger pins the commit, license finding,
adopted mechanism and caution for every studied project. Only three roles
declare optional external skill dependencies; each is pinned and has a built-in
fallback. No third-party content is vendored.

## Extending the system

- Add a role by editing `bots/<id>/manifest.json` and `evals.json`, then run
  `npm run build` and `npm run ci`.
- Add an artifact type in `config/artifact-types.json` and reference it from
  role outputs and workflow steps.
- Add an adapter under `adapters/` that maps the portable role contract to a
  runtime; keep runtime-specific behavior out of role manifests.
- Add integration adapters behind CLI tools (GitHub/GitLab first); keep local
  repository files as the source of truth.

## Known constraints

- Orca native bot creation is owner-only inside Orca; seeding updates an
  existing home. The adapter cannot register bots by copying folders.
- Live model evaluation requires an external agent command and credentials;
  CI validates contracts and runs structural/eval harness tests.
- Human expertise remains required for legal, security, privacy and product
  trade-offs; the role system structures and documents those decisions.
