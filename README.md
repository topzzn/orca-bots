# orca-bots

[中文说明](README.zh-CN.md)

Portable software research-and-development lifecycle bots for AI agents, with a
first-class Orca native bot adapter. The repository defines clear roles,
artifact contracts, handoffs, permissions, workflow templates and evaluation
suites so agents can work individually or as a coordinated delivery team.

orca-bots is released under Apache-2.0. It has no runtime dependencies: the
validation, build, task-checking and evaluation tooling runs on Node.js 22+.

## The problem it solves

Agent skills and workflow projects are numerous but fragmented. A team can
find a strong specification skill, a security audit prompt and a code review
plugin, yet still lack:

- a shared map of who owns which lifecycle outcome and what each role must not
  do;
- machine-checkable artifacts instead of chat history as the source of truth;
- explicit handoffs, acceptance criteria and escalation paths;
- a permission protocol that separates safe local work from approval-gated
  actions and human-only decisions; and
- reproducible scenario and end-to-end evaluation.

orca-bots distills patterns from 19 listed open-source projects and 5 community
supplements into **27 original role bots**, **7 workflow templates** and a
portable protocol that Orca can run natively.

## What you get

| Layer | Contents |
| --- | --- |
| Role library | 21 core roles and 6 specialist roles with unique responsibilities, boundaries, inputs, outputs, permissions, methods, failure modes and provenance. |
| Artifact protocol | JSON schemas for tasks, artifacts, handoffs, approvals, workflows, evaluations and source ledger; Markdown content headings for 36 artifact types. |
| Orchestration | Product manager frames outcomes; delivery manager plans and tracks; artifact-based handoffs; seven workflow templates. |
| Permissions | Four tiers, approval action types, human-only decisions, strict profile triggers and recorded approvals. |
| Orca adapter | Plan and seed existing Orca native bot homes with `SOUL.md`, a real `skills/<id>/SKILL.md` and a bundled `skills/<id>/references/` protocol pack while preserving Orca-owned files. |
| Evaluation | Per-bot scenario suites with four required kinds, rubric guidance, an external-command runner and executable end-to-end benchmarks. |
| Tooling | Dependency-free CLI, schema validator, generated role docs, task checker, tests and CI. |

See the [role catalog](docs/roles.md), [architecture](docs/architecture.md) and
[getting started guide](docs/getting-started.md).

## Architecture at a glance

```mermaid
flowchart LR
    H[Human owner] -->|goal / decisions / approvals| PM[Product Manager bot]
    H --> DM[Delivery Manager bot]
    PM -->|product-brief| DM
    DM -->|handoff packet| SP[Specialist bots]
    SP -->|artifacts + evidence| DM
    PM -->|acceptance decision input| H
    DM -->|status + risks| H

    subgraph Portable core
      R[Role manifests] --> S[Skills]
      R --> C[Artifact & handoff contracts]
      R --> P[Permissions & profiles]
      R --> E[Evaluation suites]
    end

    subgraph Runtime adapters
      O[Orca native bots<br/>SOUL.md + skills + orchestration]
      G[Any Agent Skills compatible host<br/>SKILL.md + workspace protocol]
    end

    C --> O
    S --> O
    S --> G
    C --> G
```

The core rules, contracts and skills are portable. Orca is the default runtime
adapter, using native bot homes, Orca mail/orchestration, workers and worktrees.

## Quick start

```bash
git clone <your-fork-url> orca-bots
cd orca-bots
npm run ci                 # build check + contract validation + tests
node bin/orca-bots.mjs validate
node bin/orca-bots.mjs task check examples/sample-task
```

Inspect a role:

```bash
sed -n '1,120p' bots/product-manager/ROLE.md
sed -n '1,120p' bots/product-manager/skills/product-manager/SKILL.md
```

Use the portable skill: copy the `bots/<id>/skills/<id>/` directory (keeping
the directory name `<id>`) into your agent's skills directory. Each skill
directory contains `SKILL.md` with YAML `name` and `description` frontmatter,
compatible with Agent Skills style hosts. The role contract lives in
`bots/<id>/manifest.json`; the workspace protocol lives in
[docs/artifacts-and-handoffs.md](docs/artifacts-and-handoffs.md), `schemas/`,
`config/` and `workflows/` at the repository root. `orca seed` bundles the same
files under `skills/<id>/references/` so a seeded bot is self-contained.

### Orca native bots

Orca only allows the owner to create a native bot (GUI or accepted offer card).
orca-bots does **not** fake registration or edit Orca's profile database. The
adapter prepares and seeds an existing Orca bot home:

```bash
# See which of your existing Orca bots match role names and how to create the rest
node bin/orca-bots.mjs orca plan

# Seed one role into an Orca bot home you created
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --force

# Seed all matched bots (idempotent) and verify the install
node bin/orca-bots.mjs orca seed --all --force
node bin/orca-bots.mjs orca verify --live --json
```

Seeding writes `SOUL.md`, `skills/<id>/SKILL.md` and `skills/<id>/references/`
(the workspace guide, schemas, artifact types, permissions, profiles and all
seven workflow templates), backs up replaced files to
`~/.orca/orca-bots-backups/`, and never modifies `bot.json`, `AGENTS.md`,
`CLAUDE.md` or your memory files. Existing files, including dangling symlinks,
are conflicts unless `--force` is passed; `--dry-run` previews conflicts without
writing. Start a new chat with the bot after seeding so Orca loads the new
instructions, skill and references. `orca verify` checks file completeness
offline; add `--live` after seeding to check Orca registration and Home Chat
staleness. Clear bot memory only through `orca bot memory forget`, exposed as
`orca clear-memory`, so Orca's memory history does not restore removed facts;
run it with `--dry-run` first and apply with the printed `--expect-plan <hash>`.
Read the complete [Orca adapter guide](docs/orca-adapter.md)
for the creation workflow, verification with `orca bot list` and Orca
coordination commands.

## Role library

The library covers the full lifecycle from pre-sales and discovery to design,
build, verification, delivery, operations and governance.

| Group | Roles |
| --- | --- |
| Product & experience | Product Manager, User Researcher, UX & Interaction Designer, UI & Visual Designer, Design System Designer |
| Business & governance | Pre-Sales Consultant, Business Analyst, Legal & Compliance Counsel, Privacy Compliance Specialist |
| Technology | Software Architect, Software Engineer, Frontend Engineer, Backend Engineer, AI / ML Engineer, Data Engineer, Infrastructure & Platform Engineer |
| Quality & risk | Code Reviewer, QA Engineer, Security Engineer, Performance Engineer, Accessibility Specialist |
| Delivery & operations | Project & Delivery Manager, Technical Writer, Release Manager, SRE & Observability Engineer, Incident Responder, Data & Growth Analyst |

Full responsibilities, boundaries and artifact contracts: [docs/roles.md](docs/roles.md).

## How bots work together

- **Single bot**: invoke any skill directly for a scoped task. It still writes
  artifacts, requests missing information and stops at approvals.
- **Composed team**: the product manager bot owns *what, why, scope and
  acceptance*; the delivery manager bot owns *who, when, dependencies, risks and
  handoffs*. They do not create a third super-orchestrator.
- **Artifact handoffs**: bots exchange versioned files under
  `.orca-bots/tasks/<task-id>/` with explicit acceptance criteria, evidence,
  decisions, risks and open questions. Chat is coordination, not the record.
- **Workflow templates**: new product 0 to 1, feature iteration, bug fix,
  incident response, security audit, compliance review and pre-sales solution.
  Templates guide composition but do not block direct single-bot use.

## Permissions, profiles and sources

- **Four permission tiers**: read-only analysis, local reversible write,
  approval-required execution, and human-only decisions. Ambiguity defaults to
  the higher-risk tier. See [docs/permissions.md](docs/permissions.md).
- **Profiles**: `strict` (default), `balanced` and `fast`. Production release,
  payments, privacy data, auth, migrations, compliance commitments and security
  response always force `strict`; quality gates are never skipped to save time
  or tokens. See [docs/profiles.md](docs/profiles.md).
- **Sources**: 24 studied projects are pinned by commit and license finding in
  [sources/ledger.json](sources/ledger.json) and explained in
  [docs/sources.md](docs/sources.md). No third-party text is copied. Optional
  external dependencies are pinned, documented and never required for core use.

## Evaluation

```bash
npm run validate                                  # contract + eval suite checks
node bin/orca-bots.mjs task check examples/sample-task
node bin/orca-bots.mjs eval run --bot product-manager \
  --case normal-deliverable --command "<your agent command>"
node bin/orca-bots.mjs benchmark run --id bugfix \
  --command "<your agent command>"
```

The evaluation system has three layers: contract/install checks, per-bot
scenario suites (normal, missing-information, overreach/high-risk,
return-upstream) and end-to-end benchmark workflows compared with a single-agent
baseline. Scenario runs stage the bot skill and protocol references in the
workspace and never pass the expected protocol answer or repository root to the
agent command. See [docs/evaluation.md](docs/evaluation.md) for the runner
contract, metrics and honest reporting rules.

## Repository layout

```text
bots/<id>/manifest.json       structured role contract
bots/<id>/evals.json          four-scenario evaluation suite
bots/<id>/ROLE.md             generated role charter
bots/<id>/skills/<id>/SKILL.md generated loadable skill
config/                       artifact types, profiles, permissions
schemas/                      JSON schemas and artifact content contracts
workflows/                    end-to-end workflow templates
evals/benchmarks/             end-to-end benchmark definitions
examples/sample-task/         valid task folder checked by CI
tools/                        build, validation, eval runner, Orca seeding
bin/orca-bots.mjs             command-line entry point
adapters/orca/                Orca adapter notes and examples
docs/                         English canonical documentation
docs/zh-CN/                   Chinese entry documentation
sources/ledger.json           pinned source ledger
evals/fixtures/               synthetic benchmark fixtures
```

## Status and limits

- Role contracts, schemas, workflows, task checking and Orca seeding are
  machine-validated in CI.
- Native Orca bot creation cannot be performed non-interactively: the owner
  creates each bot in Orca, then `orca seed` populates it. Seeding existing
  bots that already auto-started a Home Chat also needs `orca bot new-chat
  --bot "<name>"` (or a new chat) before the seeded SOUL and skills load.
  Actual Orca session loading of seeded skills is a manual verification step
  documented in the adapter guide.
- **Permission tiers are declared role policy, not an Orca runtime sandbox.**
  In tested Orca 1.4.313 bots run with the configured agent's host access, and
  Orca has no per-bot permission profile for seeded role bots. Configure Orca
  permission rules, isolated worktrees and human approval gates, and do not
  treat a prompt-declared `read_only` tier as enforced isolation.
- The evaluation runner executes an external agent command supplied by you; this
  repository does not bundle model credentials or a default model provider.
  Per-bot rubrics require human or judge review; structural assertions are
  automated.
- orca-bots provides decision support and workflow enforcement, not legal
  advice, security certification or final approval authority. Named humans own
  those decisions.

## License and contributing

Apache-2.0. See [LICENSE](LICENSE), [NOTICE](NOTICE) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Contributions use DCO sign-off
and inbound=outbound licensing; see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Chinese contributing guide](docs/zh-CN/contributing.md).
