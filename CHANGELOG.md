# Changelog

All notable changes to this project are documented in this file. The format
follows Keep a Changelog and versions use Semantic Versioning.

## [Unreleased]

### Fixed

- Orca seeding treats dangling symlinks as conflicts, refuses to write through
  symlink ancestors, and lets `orca seed --dry-run` preview conflicts without
  writing.
- Orca seeding bundles `skills/<id>/references/` (schemas, workspace guide,
  config and workflow templates) and generated skills index workflow templates.
- Workflow templates no longer let required steps depend on inputs produced only
  by optional steps, and no longer combine `required: true` with `when`;
  validation enforces both and requires approval/human-decision gates to declare
  actions.
- `task check` enforces required workflow outputs and approved unconditional
  gates on `done`, requires `human:<name>` approver identifiers, validates
  strict-trigger names, skipped required owners and `supersedes` references, and
  requires all handoff/approval files to be registered.
- Evaluation requests no longer include expected protocol status; the eval
  runner no longer exposes repository root or case id and stages skill
  references inside the workspace.
- Benchmark pass criteria require accepted, evidenced required artifacts and a
  terminal outcome; benchmark prompts and fixtures (tiny-notes archive,
  security-audit scope/gates, seven metrics) are aligned.
- CLI exits 2 on unknown flags and invalid `--timeout-ms`, documents `--no-links` and `--timeout-ms` consistently, and `orca plan` exits 0 when a plan with conflicts is produced.

## [0.1.0] - 2026-12-15

### Added

- 27 portable role bots (21 core, 6 specialist) covering discovery, product and
  UX, business and governance, architecture and engineering, quality and risk,
  delivery, operations and specialist domains.
- Seven workflow templates: new product 0 to 1, feature iteration, bug fix,
  incident response, security audit, compliance review and pre-sales solution.
- Portable artifact, handoff, task, approval, evaluation and source-ledger
  schemas with dependency-free validation tooling.
- Per-bot evaluation suites covering normal delivery, missing information,
  overreach/high-risk requests and returning work upstream, plus an executable
  end-to-end benchmark runner with required-artifact, gate-record and
  required-only metric checks.
- Strict task checker: outcome/status mapping, named-human approval fields,
  artifact registration-independent reference checks, workflow/role references
  and documented skipped roles.
- Orca native bot adapter: plan and seed existing Orca bot homes, generate
  SOUL.md and real `skills/<id>/SKILL.md` directories, preserve Orca-owned
  files and back up replaced files.
- Source ledger of 19 required projects plus 5 community supplements with
  pinned commits, verified license findings and adoption decisions.
- English canonical documentation plus Chinese entry documentation, Mermaid
  architecture diagrams, contributing guide, CI and tests.
