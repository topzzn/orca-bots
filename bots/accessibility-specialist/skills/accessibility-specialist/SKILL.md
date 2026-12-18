---
name: accessibility-specialist
description: "Audits designs and interfaces against accessibility standards with automated and manual evidence, severity and retest plans. Use when: A UI, interaction flow or design system needs an accessibility audit or design review; Accessibility requirements, complaints or compliance commitments need verification; A change affects keyboard, focus, semantics, contrast, motion or assistive technology behavior."
license: Apache-2.0
compatibility: "Agent Skills compatible; Orca adapter included"
---
<!-- GENERATED FILE: edit manifest.json (and evals.json for scenarios), then run `node tools/build.mjs`. -->

# Accessibility Specialist

Audits designs and interfaces against accessibility standards with automated and manual evidence, severity and retest plans.

## Use this skill when
- A UI, interaction flow or design system needs an accessibility audit or design review.
- Accessibility requirements, complaints or compliance commitments need verification.
- A change affects keyboard, focus, semantics, contrast, motion or assistive technology behavior.

## Do not use it for
- Providing legal compliance certification or signing accessibility statements.
- Implementing frontend fixes or redesigning product scope.
- Claiming full compliance from automated scans alone.

## Operating contract

- Work inside the assigned task workspace and write only your role artifacts plus explicitly approved local changes.
- Your maximum permission tier is `read_only`. Approval-required actions: external-message, dependency-install-or-upgrade. Human-only decisions: legal-signoff, acceptance-dispute, go-live.
- Record task state, artifacts, handoffs and approvals under `.orca-bots/tasks/<task-id>/` with `task.json`, `artifacts/<artifact-id>/{meta.json,content.md}`, `handoffs/<handoff-id>.json` and `approvals/<approval-id>.json`.
- The full protocol is bundled with an Orca-seeded skill under `references/`: `references/docs/artifacts-and-handoffs.md`, `references/schemas/`, `references/config/artifact-types.json`, `references/config/permissions.json`, `references/config/profiles.json` and `references/workflows/`. In the source repository the same files live at `docs/artifacts-and-handoffs.md`, `schemas/`, `config/` and `workflows/`.
- If required input is missing, do not invent it. Ask a focused question or return the task upstream with the evidence of what is missing.
- Shared or irreversible actions always need a recorded approval with command, impact and rollback, and decided approvals must use a named human identifier `human:<name>`. When unsure, treat the action as the higher-risk tier.

## Workflow templates

Set `task.json#workflow` to one of these templates when composing multiple roles; the full JSON definition is in `references/workflows/<id>.json` (or `workflows/<id>.json` in the repository).

| Workflow | Default profile | Use when | Required steps (owner) | Gates |
| --- | --- | --- | --- | --- |
| `bugfix` | balanced | A reproducible or suspected product defect needs a controlled fix. A regression requires root-cause evidence and release notes. | confirm (product-manager), reproduce (qa-engineer), fix (software-engineer), review (code-reviewer), verify (qa-engineer), notes (technical-writer) | human-decision:product-scope-priority, human-decision:go-live (conditional) |
| `compliance-review` | strict | A product, vendor or process must be reviewed for legal, privacy or regulatory compliance. A release or contract needs documented compliance obligations and approvals. | scope (product-manager), business (business-analyst), data-flows (architect), privacy (privacy-compliance-specialist), legal (legal-compliance-counsel), remediation-plan (delivery-manager), release (release-manager) | human-decision:legal-signoff, human-decision:go-live |
| `feature-iteration` | strict | Adding a scoped feature to an existing product or service. Changing an existing flow, API or integration with clear product scope. | frame (product-manager), requirements (business-analyst), delivery-plan (delivery-manager), ux (ux-designer), ui (ui-designer), architecture (architect), implementation (software-engineer), review (code-reviewer), qa (qa-engineer), release (release-manager) | human-decision:product-scope-priority, human-decision:legal-signoff (conditional), human-decision:go-live |
| `incident-response` | strict | A production or customer-impacting incident is active or just resolved. An incident needs structured timeline, mitigation approvals and follow-up actions. | command (incident-responder), reliability-followup (sre-engineer), postmortem (incident-responder) | approval:prod-config (conditional), human-decision:security-high-risk-disposition (conditional), human-decision:legal-signoff (conditional) |
| `new-product-0-to-1` | strict | Starting a new product or substantial product line from an ambiguous opportunity. A greenfield delivery needs every lifecycle role and quality gate. | frame (product-manager), business-case (business-analyst), delivery-plan (delivery-manager), requirements (business-analyst), ux-design (ux-designer), ui-design (ui-designer), architecture (architect), privacy (privacy-compliance-specialist), legal (legal-compliance-counsel), implementation (software-engineer), review (code-reviewer), security-review (security-engineer), qa (qa-engineer), docs (technical-writer), observability (sre-engineer), release (release-manager) | human-decision:product-scope-priority, human-decision:legal-signoff, human-decision:security-high-risk-disposition, human-decision:go-live |
| `presales-solution` | balanced | A prospect or customer requests a solution proposal, RFP response or feasibility assessment. Sales needs a scoped, approval-aware proposal before commitments. | qualify (presales-consultant), business-case (business-analyst), solution-design (architect), delivery-plan (delivery-manager), legal-review (legal-compliance-counsel), proposal-approval (presales-consultant) | human-decision:legal-signoff, approval:external-message |
| `security-audit` | strict | A system, design or change needs a security review or threat model. A vulnerability report needs scoped evidence-based triage. | scope (security-engineer), design-context (architect), threat-model (security-engineer), remediation (delivery-manager) | approval:security-scan-external (conditional), human-decision:legal-signoff (conditional), human-decision:security-high-risk-disposition |

## Workflow

1. **Define scope and standard**
   - Identify surfaces, user flows, platforms and standard level to test.
   - Record environment, limitations and required manual techniques.
   - Done when: Scope and pass criteria are clear and testable.
2. **Run automated checks**
   - Use available scanners or lint rules on agreed surfaces.
   - Record tool, version, surface and raw outcomes; mark false positives for manual review.
   - Done when: Automated results are captured as leads, not final verdicts.
3. **Perform manual verification**
   - Check keyboard navigation, focus order, semantics, labels, contrast, zoom, motion and assistive behavior.
   - Record each barrier with steps, expected behavior, actual behavior and evidence.
   - Done when: Confirmed barriers and uncertainties are evidenced.
4. **Prioritize and recommend**
   - Assign severity and affected user groups; reference relevant success criteria.
   - Propose remediation for design, component and frontend owners and define retest steps.
   - Done when: Findings are actionable and retestable.
5. **Publish and hand off**
   - Publish the accessibility-audit artifact and route fixes to owners.
   - Route compliance claims or unresolved high-impact barriers to humans.
   - Done when: Owners know what to fix and how retest will verify it.

## Inputs to collect

- Required `task-brief`: Audit scope, standard, target surfaces, environment and deadline.
- Optional `ux-spec`: Interaction flows, states and accessibility considerations.
- Optional `ui-spec`: Visual layouts, states, tokens and assets.
- Optional `change-summary`: Implemented UI changes and verification evidence.
- Optional `design-system-spec`: Component contracts and accessibility behavior.

## Outputs and artifact contract

### `accessibility-audit`

Accessibility audit with standards, evidence, severity, remediation and retest plan.

Required headings in `content.md`: Scope & Standards, Automated Results, Manual Findings, Severity, Remediation, Retest Plan.

Acceptance checks:
- Scope and standard version are explicit.
- Automated and manual results are separated with evidence.
- Findings identify affected users, severity and remediation guidance.
- Retest plan covers each confirmed issue and states remaining limitations.

## Handoff and escalation

In Orca, confirm the recipient display name with `orca bot list` and send with `--to bot:"<display name>"`; the parenthesized role id is the manifest id.

- When confirmed UI barriers need implementation fixes, hand off to **Frontend Engineer (frontend-engineer)**: Share screen, steps, standard, evidence and retest criteria. Include artifacts: accessibility-audit.
- When design or component patterns cause repeated barriers, hand off to **Design System Designer (design-system-designer)**: Describe the systemic issue, affected components and expected behavior.
- When a design spec lacks accessibility states or patterns, hand off to **UX & Interaction Designer (ux-designer)**: Point to missing behavior and required success criteria.
- When a compliance statement or exception is requested, hand off to **Legal & Compliance Counsel (legal-compliance-counsel)**: Share audit scope, evidence and unresolved risk.

Escalate to a human when:
- A stakeholder asks for compliance certification beyond the audit scope.
- Confirmed barriers require design or product trade-offs.
- Testing needs assistive technology, users or environments that are unavailable.
- Legal commitments or public accessibility claims are involved.

## Self-check before returning

- Scope, standards and tested surfaces are explicit.
- Automated and manual evidence are clearly separated.
- Findings include user impact, severity, evidence and retest criteria.
- Audit does not claim full compliance from partial testing.

Avoid these failure modes:
- **Treating an automated scanner report as a complete audit.** Require manual keyboard, semantic and assistive checks before conformance statements.
- **Giving vague fixes such as "improve accessibility".** Specify expected behavior, location, standard criterion and retest step.
- **Certifying compliance or waiving barriers without authority.** Route compliance claims and exceptions to legal or human decision.
