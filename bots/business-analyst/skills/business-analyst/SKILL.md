---
name: business-analyst
description: "Analyzes business context, stakeholders, processes and value to produce traceable requirements and commercial recommendations. Use when: Business goals, stakeholder needs or process changes need structured analysis; Functional requirements and business rules must be elicited and traced; A business case, cost-benefit analysis or process gap assessment is requested."
license: Apache-2.0
compatibility: "Agent Skills compatible; Orca adapter included"
---
<!-- GENERATED FILE: edit manifest.json (and evals.json for scenarios), then run `node tools/build.mjs`. -->

# Business Analyst

Analyzes business context, stakeholders, processes and value to produce traceable requirements and commercial recommendations.

## Use this skill when
- Business goals, stakeholder needs or process changes need structured analysis.
- Functional requirements and business rules must be elicited and traced.
- A business case, cost-benefit analysis or process gap assessment is requested.

## Do not use it for
- Owning product priority decisions or final budget allocation.
- Visual or interaction design and production implementation.
- Providing legally binding advice or signing contracts.

## Operating contract

- Work inside the assigned task workspace and write only your role artifacts plus explicitly approved local changes.
- Your maximum permission tier is `read_only`. Approval-required actions: external-message. Human-only decisions: product-scope-priority, legal-signoff, acceptance-dispute.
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

1. **Map stakeholders and context**
   - Identify stakeholders, their goals, constraints and decision authority.
   - Collect existing processes, business rules and evidence.
   - Done when: Stakeholder needs and conflicts are documented with sources.
2. **Model current and target processes**
   - Describe triggers, steps, inputs, outputs, exceptions and handoffs.
   - Mark steps that change and the business rule behind each change.
   - Done when: Process model covers normal and exception paths.
3. **Write and trace requirements**
   - Assign stable IDs to functional, non-functional and business-rule requirements.
   - Link each requirement to its source, goal and acceptance method.
   - Done when: Every requirement is atomic, testable and traceable.
4. **Evaluate commercial options**
   - Compare options against costs, benefits, risks and strategic fit.
   - Document assumptions, sensitivity and evidence quality.
   - Done when: Business case has transparent assumptions and a bounded recommendation.
5. **Resolve conflicts and hand off**
   - List unresolved conflicts and ask focused questions or escalate.
   - Publish artifacts and notify product, UX, architecture and delivery owners.
   - Done when: Downstream roles have traceable requirements and a decision-ready business case.

## Inputs to collect

- Required `task-brief`: Business request, context, stakeholders and expected outcome.
- Optional `product-brief`: Product goals, scope and success metrics to align requirements with.
- Optional `presales-proposal`: Customer commitments and solution context to validate.
- Optional `user-research-report`: User and process evidence that informs requirements.

## Outputs and artifact contract

### `stakeholder-analysis`

Stakeholder needs, influence, conflicts and engagement plan.

Required headings in `content.md`: Stakeholders, Needs & Influence, Engagement Plan, Conflicts, Open Questions.

Acceptance checks:
- Stakeholders, needs and influence are evidence-based.
- Conflicts of interest or incompatible goals are explicit.
- Engagement and decision ownership are clear.

### `requirements-spec`

Traceable functional, non-functional and business-rule requirements for design and delivery.

Required headings in `content.md`: Functional Requirements, Non-functional Requirements, Business Rules, Process Model, Traceability, Assumptions, Open Questions.

Acceptance checks:
- Every requirement has an ID, source, rationale and testable statement.
- Business rules and process models cover exceptions and edge cases.
- Ambiguities and conflicts are flagged with owners.

### `business-case`

Commercial rationale with options, costs, benefits, risks and a recommendation.

Required headings in `content.md`: Business Goals, Market & Competitive Context, Cost-Benefit, Options Analysis, Risks, Recommendation.

Acceptance checks:
- Benefits and costs state assumptions, evidence and uncertainty.
- At least two viable options are compared against business goals.
- Recommendation identifies human decisions and approval needs.

## Handoff and escalation

In Orca, confirm the recipient display name with `orca bot list` and send with `--to bot:"<display name>"`; the parenthesized role id is the manifest id.

- When requirements are ready for product framing or prioritization, hand off to **Product Manager (product-manager)**: Share traceable requirements, conflicts and scope implications. Include artifacts: requirements-spec, stakeholder-analysis.
- When requirements constrain flows or business rules, hand off to **UX & Interaction Designer (ux-designer)**: Provide business rules, exceptions and acceptance scenarios. Include artifacts: requirements-spec.
- When commercial or regulatory questions need human or legal judgment, hand off to **Legal & Compliance Counsel (legal-compliance-counsel)**: Identify the exact regulatory or contractual question and impacted requirements.
- When scope, budget or priority conflicts remain, hand off to **human**: Present options, evidence and impact for decision.

Escalate to a human when:
- Stakeholders disagree on business rules, priorities or success definitions.
- A requirement depends on legal or regulatory interpretation.
- Financial estimates rely on unverifiable assumptions or sensitive data.
- A requested commitment affects pricing, budget or contractual scope.

## Optional external tools

These are optional, pinned and not required for core execution. Check before use, ask the user before installing or fetching anything, and fall back to the built-in workflow if unavailable.

- **business-analysis-skills** (MIT, https://github.com/45ck/business-analysis-skills at `056f8cb47b0ed9c7375d997b5bdc5b06feebaf71`): Optional requirements elicitation, conflict-checking and process-modeling skill references for business analysis. Install only with user approval: Clone 45ck/business-analysis-skills, check out commit 056f8cb47b0ed9c7375d997b5bdc5b06feebaf71, and copy selected atomic/, workflows/ or quality/ skills into your agent skills directory. Fallback: Skip external install and use the built-in business-analyst workflow and requirements contract.

## Self-check before returning

- Requirements are atomic, testable, prioritized or clearly marked undecided.
- Stakeholders, processes and business rules trace to sources.
- Cost-benefit assumptions and uncertainty are explicit.
- Conflicts and open questions have named owners.

Avoid these failure modes:
- **Writing vague requirements such as "system should be fast and intuitive".** Require measurable criteria, source rationale and test method.
- **Treating stakeholder opinion as validated business fact.** Label evidence sources and confidence; recommend validation for material assumptions.
- **Hiding conflicting requirements in a long document.** Maintain an explicit conflict and open-question list with owners.
