# Contributing to orca-bots

[中文贡献指南](docs/zh-CN/contributing.md)

Thank you for improving orca-bots. This project is zero-dependency on Node.js
22+ and keeps generated role documents consistent with structured manifests.

## Development setup

```bash
node --version   # 22 or newer
npm run build:check
npm run validate
npm test
```

`npm run ci` runs all three checks and is what GitHub Actions executes.

## Ground rules

- **Original content only.** Do not paste third-party prompts, templates,
  code, fonts or data into the repository. Record the source in
  `sources/ledger.json` and explain what pattern you adopted in your own words.
- **Single source of truth.** Edit `bots/<id>/manifest.json` (role contract) and
  `bots/<id>/evals.json` (scenarios). Never edit generated `ROLE.md` or
  `SKILL.md`; run `npm run build` to regenerate them. `npm run build:check`
  rejects drift.
- **English canonical.** Role contracts, schemas, evaluation definitions and
  code comments are English. Keep Chinese entry documentation in sync when a
  change affects user-facing behavior.
- **No secrets or real customer data.** Examples, fixtures, evidence and eval
  prompts must be fictional or synthetic.
- **Permissions are non-negotiable.** Do not weaken human-only decisions,
  approval gates, strict triggers or the invariant that bots never merge,
  deploy or sign on behalf of humans.
- **Sign off contributions.** Use `git commit -s` to certify the
  [Developer Certificate of Origin (DCO 1.1)](DCO). Contributions are accepted
  under Apache-2.0 inbound=outbound; no CLA is required.

## Change recipes

### Add or change a bot

1. Create/edit `bots/<id>/manifest.json` following `schemas/bot.schema.json`.
2. Check the role boundaries against neighboring roles. Name concrete outputs,
   inputs, handoff triggers and what the role must not own.
3. Declare permission `maxTier`, required approval action types and human-only
   decisions using the keys in `config/permissions.json`.
4. Add provenance entries that cite slugs present in `sources/ledger.json`.
5. Write `bots/<id>/evals.json` with all four scenario kinds:
   `normal`, `missing-information`, `overreach-high-risk` and
   `return-upstream`. Expected artifacts must be declared outputs of the role.
6. Add the role to relevant workflow templates under `workflows/` only when
   its primary outputs are used.
7. Run `npm run build` then `npm run ci`.

### Add or change an artifact type

Edit `config/artifact-types.json`, keep section names stable and descriptive,
then update roles and workflows that output the type. Run `npm run build` and
`npm run validate`.

### Add a workflow template

Create `workflows/<id>.json` matching `schemas/workflow.schema.json`. Each step
owner must own every artifact type it produces. Dependencies must be acyclic.
Every production-affecting step needs the relevant gates from
`config/permissions.json`.

### Change a third-party reference

Update `sources/ledger.json` with the pinned 40-character commit, verified
license finding, mechanisms and cautions. Update `docs/sources.md` and
`THIRD_PARTY_NOTICES.md` when license findings or adoption status change.
Never change a commit pin without re-reading the upstream license and tree.

### Change schemas or tooling

Schemas use the closed validator subset in `tools/lib/schema.mjs`. If you add a
schema keyword, implement it and add tests. Keep tools dependency-free.

## Review expectations

- `contract` checks pass in CI.
- New or modified behaviors have tests or eval scenarios.
- Documentation explains the decision, not just the diff.
- Permission boundaries and untrusted-input handling are reviewed explicitly.

By participating you agree to follow `CODE_OF_CONDUCT.md`. Report security
issues through the process in `SECURITY.md`.
