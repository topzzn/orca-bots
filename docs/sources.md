# Sources and Provenance

Snapshot: 2026-12-15 (UTC). The complete machine-readable ledger is
[`sources/ledger.json`](../sources/ledger.json), validated by
`schemas/ledger.schema.json` and linked to every role's `provenance` entries by
`npm run validate`.

## Method

- Every listed project plus targeted community supplements was inspected via
  the GitHub API at a pinned 40-character `main` commit: metadata, license
  files, repository trees and key `SKILL.md`/docs/script files. Large
  repositories (up to ~1.68 GB) were not cloned.
- License findings come from actual license/notice files, not only GitHub's
  detector. Special findings are noted below.
- No third-party source code, prompts, templates, fonts, images or data are
  copied into this repository. Each bot cites which mechanism informed its
  design in `manifest.json#provenance`.
- Three roles declare pinned, optional external dependencies. They are not
  required, not vendored and not automatically installed.

## Ledger summary

| Project | Pinned commit | License finding | Adoption | Mainly informs |
| --- | --- | --- | --- | --- |
| `obra/superpowers` | `522986da…` | MIT | method reference | implementation, verification, review |
| `backnotprop/pstack` | `cc58f4ec…` | MIT | method reference | playbook routing, verifier, delivery |
| `michael-denyer/pstack-claude` | `843f044e…` | MIT + extra MIT notices | method reference | generated adapters, Orca seat notes |
| `mattpocock/skills` | `4cf254eb…` | MIT | method reference | triage, task graphs, review |
| `affaan-m/ECC` | `98f77d1c…` | MIT | method reference | review thresholds, verification, security |
| `elementalsouls/Claude-BugHunter` | `6f1e3634…` | MIT code + CC BY 4.0 content | method reference | scope enforcement, fail-closed state |
| `cloudflare/security-audit-skill` | `8304034d…` | MIT | **optional dependency** | security audit shell, evidence gates |
| `ayghri/i-have-adhd` | `658a9d0f…` | MIT | method reference | output contracts, evaluation harness |
| `Tracer-Cloud/opensre` | `4263a99f…` | Apache-2.0 | method reference | SRE runbooks, incident evidence |
| `tt-a1i/archify` | `3383334a…` | Apache-2.0 + historical/component notices | method reference | typed design IR, diagnostics |
| `alibaba/open-code-review` | `9cb5ae13…` | Apache-2.0 | method reference | diff review protocol, coverage |
| `DietrichGebert/ponytail` | `c0184881…` | MIT | method reference | independent review, PR boundaries |
| `vitali87/code-graph-rag` | `495a8274…` | MIT + third-party texts | method reference | graph evidence, explicit gaps |
| `ibelick/ui-skills` | `6cd5a3c8…` | MIT site code; third-party content licenses unclear | method reference | UI criteria, registry patterns |
| `Fission-AI/OpenSpec` | `3a369962…` | MIT | method reference | artifact graph, delta specs |
| `anthropics/skills` | `c82f95bc…` | Per-skill Apache-2.0; no root LICENSE; GPL/OFL notices | method reference | Agent Skills format, evaluation loop |
| `github/spec-kit` | `88a1d6ca…` | MIT | method reference | spec/plan/tasks, assessment gates |
| `bmad-code-org/BMAD-METHOD` | `466d3822…` | MIT + trademark notice | method reference | role method, ticket tree |
| `NVIDIA/auto-ontology` | `fbde128d…` | Apache-2.0 | method reference | metrics, lineage, runtime contracts |
| `phuryn/pm-skills` | `9af7bfd0…` | MIT | **optional dependency** | PM discovery, PRD, analytics |
| `alirezarezvani/claude-skills` | `40b19f35…` | MIT | method reference | RFP, process mapping, compliance |
| `wshobson/agents` | `ec7a90c0…` | MIT | method reference | multi-agent team boundaries |
| `45ck/business-analysis-skills` | `056f8cb4…` | MIT | **optional dependency** | BA workflows and quality gates |
| `NEU-ZHA/legal-ai-skills` | `d98457fa…` | MIT + NOTICE exceptions | method reference | legal fact/citation discipline |

Full 40-character commits, mechanisms, used-by roles and cautions are in
`sources/ledger.json`.

## Special license findings and exclusions

- **BMAD-METHOD**: MIT plus trademark notice; BMad names/logo are not granted.
  We use methodology patterns only and do not use BMad branding.
- **Claude-BugHunter**: code is MIT; documentation/skill content is CC BY 4.0
  with attribution requirements. We did not copy content and deliberately
  exclude offensive `hunt-*` workflows.
- **anthropics/skills**: no repository-wide LICENSE; each of 18 skill
  directories carries Apache-2.0 `LICENSE.txt`, and `THIRD_PARTY_NOTICES.md`
  includes GPL-3.0 FFmpeg and SIL OFL fonts. We did not bundle any skill or
  asset.
- **archify**: layered licenses (Apache-2.0 current, historical MIT, component
  MIT, brand/icon notices); no code or assets reused. Very large repository.
- **ibelick/ui-skills**: site code MIT, but third-party skill texts and
  design-md files lack uniform license metadata; only public patterns and our
  own review criteria are used.
- **pstack-claude / pstack**: extra NOTICE/MIT files from upstream Cursor kit
  and mirrored content; no files copied.
- **NEU-ZHA/legal-ai-skills**: NOTICE excludes a cited manual and some
  third-party content; China-law focus and paid PKULaw MCP are not adopted.

## Optional dependencies

| Role | Dependency | Commit | License | Use | Fallback |
| --- | --- | --- | --- | --- | --- |
| `product-manager` | `phuryn/pm-skills` | `9af7bfd0bc47fdad43c2eaa7a43cd13918e7aaef` | MIT | Optional PM skill references | Built-in product manager workflow |
| `business-analyst` | `45ck/business-analysis-skills` | `056f8cb47b0ed9c7375d997b5bdc5b06feebaf71` | MIT | Optional BA technique/quality skills | Built-in BA workflow |
| `security-engineer` | `cloudflare/security-audit-skill` | `8304034de403082b389a20eeef0e19ad4bc2078c` | MIT | Optional deterministic audit scripts | Built-in threat model and assessment |

Installation is manual via a pinned checkout and copying selected skill
directories; verify licenses and upstream notices yourself. Never install
silently from a bot; ask the user first.
