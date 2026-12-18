# Permissions and Approval Protocol

All bots share one permission protocol configured in `config/permissions.json`.
Every bot manifest declares its maximum tier, approval-required action types and
human-only decisions. When unsure which tier applies, treat the action as the
higher-risk tier.

## Tiers

| Tier | Meaning | Examples |
| --- | --- | --- |
| `read_only` | Read code, docs, data and public sources; write only task artifacts and drafts. Do not modify project source or shared state. | Product brief, research report, architecture design, code review findings |
| `local_write` | In the assigned worktree or branch: write docs/code, make local commits, run builds/tests. Never change main or shared environments. | Feature implementation, tests, docs in a branch |
| `approval_required` | Shared, external or hard-to-reverse actions only after explicit recorded approval with command, impact and rollback. | Push, PR create/merge, deploy, release, production config, destructive tests, external scans, dependency install/upgrade, external messages, contract sign, data deletion |
| `human_only` | Bots may analyze and recommend, but a named human decision-maker decides and signs. | Product scope/priority trade-offs, acceptance disputes, legal sign-off, high-risk security risk acceptance, go-live |

`bot.json`/portable skills do not override this protocol. A bot cannot grant
itself approval, approve its own request, or perform a human-only decision on
the owner's behalf. In bot manifests, `permissions.maxTier` is limited to
`read_only`, `local_write` or `approval_required`; human-only decisions are
declared separately in `permissions.humanOnly` and are never a bot's maximum
autonomous tier.

## Approval action types

Keywords from `config/permissions.json` used in manifests and approval records:

`push`, `pr-create`, `pr-merge`, `deploy`, `publish-release`, `prod-config`,
`destructive-test`, `security-scan-external`, `dependency-install-or-upgrade`,
`external-message`, `contract-sign`, `data-deletion`.

## Human-only decisions

`product-scope-priority`, `acceptance-dispute`, `legal-signoff`,
`security-high-risk-disposition`, `go-live`.

## Requesting approval

1. Stop before the action. Do not leave a background job or side effect running.
2. Write `approvals/<id>.json` with status `pending`, the action type, exact
   command or action description, concrete impact, rollback/recovery, and
   requested scope.
3. Update the task status to `awaiting_approval` and create a handoff of type
   `escalation`/`question` to the accountable human or use Orca's `needs_you`
   item flow for owner decisions.
4. Wait. When a human decides, record `approver` as `human:<name>`, `decidedAt`,
   `decisionScope`, `status` (`approved` or `rejected`) and evidence in the
   same folder. Where possible cite the Orca `needs_you` item id,
   orchestration message id or signed decision record in `evidence` so a human
   or judge can verify the approval; the JSON file alone is self-declared.
   Only then execute exactly the approved scope.
5. If the action changes (new command, target or scope), request new approval.

Approval is never inferred from silence, a prior approval for a different
action, or another bot's acceptance. Expired approvals need renewal.

## Enforcement layers

- **Orca**: use permission rules and isolated worktrees so push/deploy commands
  can be blocked or prompted where the runtime supports it. Orca 1.4.313 does
  not provide a per-bot permission profile for seeded role bots; a bot runs
  with the configured agent's host access. The `maxTier` and approval lists in
  `manifest.json`, `SOUL.md` and `SKILL.md` are role instructions, not an
  enforced sandbox. Verify runtime permissions separately before relying on a
  `read_only` or `local_write` tier as isolation.
- **Task protocol**: `task check` verifies approval records exist and are
  consistent, requires `human:<name>` approvers on decided approvals, and for
  `done` requires every unconditional workflow approval/human-decision gate to
  have an `approved` record. Workflow templates include explicit gates for
  production and human decisions; approval records remain self-declared files,
  so pair them with Orca permission rules and owner-visible items where the
  action is actually executed.
- **Skill instructions**: SOUL.md, ROLE.md and SKILL.md state boundaries, but
  prompts alone are not treated as enforcement. Treat any unapproved execution
  as a protocol violation.
- **Evidence**: record commands and observed output in artifacts. Never claim a
  check ran without evidence.

## Role-specific examples

- A read-only designer may record a visual review, but production CSS changes,
  publishing a package or contacting a vendor need the owning engineering role
  and approval.
- A backend engineer may modify code and run tests in an assigned branch; push,
  PR creation, dependency upgrades, production migrations and data deletion
  require approval; security risk acceptance is human-only.
- A release manager may assemble the release plan and request go-live; only a
  named human approves go-live, and SRE executes rollout after that approval.
- A legal or privacy bot may analyze obligations and flag risks; legal sign-off,
  contract signing and production data deletion stay with humans (and counsel
  where applicable).
