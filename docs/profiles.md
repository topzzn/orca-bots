# Quality Profiles and Model Guidance

Configuration: `config/profiles.json`.

## Profiles

| Profile | Purpose | Required checks | Optional depth |
| --- | --- | --- | --- |
| `strict` (default) | Production-grade and high-risk delivery | contract validation, required reviews, complete evidence, human approval gates | full |
| `balanced` | Low-risk feature work with lighter optional docs/reviews | same mandatory checks | focused |
| `fast` | Low-risk prototypes and internal tools | contract validation, evidence completeness, human approval gates | minimal |

Skipping planned roles in `balanced` or `fast` requires a documented rationale:
record `skippedRoles: [{ "role": "<bot-id>", "rationale": "..." }]` in
`task.json`. The task checker validates known roles, non-empty rationale, that
the role is in `task.roles`, and that it is not the owner of a required
workflow step; `strict` tasks must not contain `skippedRoles`. Mandatory gates
and approvals are never removed.

## Strict triggers

If any of these applies, the task profile is forced to `strict` regardless of
the requested profile:

`production-release`, `payments-or-billing`, `privacy-or-personal-data`,
`authentication-or-authorization`, `data-migration`,
`external-compliance-commitment`, `security-vulnerability-response`.

`task check` rejects tasks that list strict triggers while using another
profile, and rejects trigger names outside the list above. Delivery plans must
record applicable triggers.

## Conflict rule

Quality gates and evidence outrank time and token savings. When budget or
deadline is tight, reduce scope through the product manager and human owner;
do not lower mandatory checks. A missing gate blocks the task rather than
silently passing.

## Model profiles

Manifests declare `modelProfile.reasoning` (`low|medium|high|xhigh`),
`modelProfile.context` (`small|medium|large`) and notes. These are hints for
capability matching in a provider-neutral way; no manifest pins a vendor model.
Workflows and Orca workers select whatever model the runtime makes available,
and evaluations record the actual model and cost where available.

Examples: architecture, legal, security and AI/ML roles use high/xhigh
reasoning; visual/UI and documentation roles use medium; broad-context roles
like delivery and architecture note large context needs. Keep context focused
on relevant artifacts and evidence rather than dumping entire repositories.
