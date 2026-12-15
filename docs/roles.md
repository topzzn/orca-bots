<!-- GENERATED FILE: edit manifest.json (and evals.json for scenarios), then run `node tools/build.mjs`. -->

# Role Catalog

The library contains **27 roles**: 21 core roles and 6 specialist roles. All role IDs are stable bot IDs; invoke a role directly or let the product manager and delivery manager compose it into a workflow.

| Bot ID | Role | Tier | Category | Primary outputs |
| --- | --- | --- | --- | --- |
| [`accessibility-specialist`](../bots/accessibility-specialist/ROLE.md) | Accessibility Specialist | specialist | quality-risk | `accessibility-audit` |
| [`ai-ml-engineer`](../bots/ai-ml-engineer/ROLE.md) | AI / ML Engineer | specialist | technology | `ml-system-design`, `change-summary` |
| [`architect`](../bots/architect/ROLE.md) | Software Architect | core | technology | `architecture-decision-record`, `technical-design` |
| [`backend-engineer`](../bots/backend-engineer/ROLE.md) | Backend Engineer | core | technology | `change-summary` |
| [`business-analyst`](../bots/business-analyst/ROLE.md) | Business Analyst | core | business-governance | `stakeholder-analysis`, `requirements-spec`, `business-case` |
| [`code-reviewer`](../bots/code-reviewer/ROLE.md) | Code Reviewer | core | quality-risk | `code-review-report` |
| [`data-analyst`](../bots/data-analyst/ROLE.md) | Data & Growth Analyst | core | delivery-operations | `data-analysis-report` |
| [`data-engineer`](../bots/data-engineer/ROLE.md) | Data Engineer | specialist | technology | `data-pipeline-design`, `change-summary` |
| [`delivery-manager`](../bots/delivery-manager/ROLE.md) | Project & Delivery Manager | core | delivery-operations | `delivery-plan`, `status-report` |
| [`design-system-designer`](../bots/design-system-designer/ROLE.md) | Design System Designer | core | product-experience | `design-system-spec`, `design-review` |
| [`frontend-engineer`](../bots/frontend-engineer/ROLE.md) | Frontend Engineer | core | technology | `change-summary` |
| [`incident-responder`](../bots/incident-responder/ROLE.md) | Incident Responder | core | delivery-operations | `incident-report`, `postmortem` |
| [`infrastructure-engineer`](../bots/infrastructure-engineer/ROLE.md) | Infrastructure & Platform Engineer | specialist | technology | `infrastructure-design`, `change-summary` |
| [`legal-compliance-counsel`](../bots/legal-compliance-counsel/ROLE.md) | Legal & Compliance Counsel | core | business-governance | `legal-compliance-memo` |
| [`performance-engineer`](../bots/performance-engineer/ROLE.md) | Performance Engineer | specialist | quality-risk | `performance-report` |
| [`presales-consultant`](../bots/presales-consultant/ROLE.md) | Pre-Sales Consultant | core | business-governance | `presales-proposal` |
| [`privacy-compliance-specialist`](../bots/privacy-compliance-specialist/ROLE.md) | Privacy Compliance Specialist | specialist | business-governance | `privacy-assessment` |
| [`product-manager`](../bots/product-manager/ROLE.md) | Product Manager | core | product-experience | `product-brief` |
| [`qa-engineer`](../bots/qa-engineer/ROLE.md) | QA Engineer | core | quality-risk | `test-plan`, `test-report` |
| [`release-manager`](../bots/release-manager/ROLE.md) | Release Manager | core | delivery-operations | `release-plan` |
| [`security-engineer`](../bots/security-engineer/ROLE.md) | Security Engineer | core | quality-risk | `security-assessment` |
| [`software-engineer`](../bots/software-engineer/ROLE.md) | Software Engineer | core | technology | `change-summary` |
| [`sre-engineer`](../bots/sre-engineer/ROLE.md) | SRE & Observability Engineer | core | delivery-operations | `observability-plan` |
| [`technical-writer`](../bots/technical-writer/ROLE.md) | Technical Writer | core | delivery-operations | `technical-doc`, `release-notes` |
| [`ui-designer`](../bots/ui-designer/ROLE.md) | UI & Visual Designer | core | product-experience | `ui-spec`, `design-review` |
| [`user-researcher`](../bots/user-researcher/ROLE.md) | User Researcher | core | product-experience | `research-plan`, `user-research-report`, `usability-report` |
| [`ux-designer`](../bots/ux-designer/ROLE.md) | UX & Interaction Designer | core | product-experience | `ux-spec` |

## Product & Experience

### Design System Designer (`design-system-designer`)

**Tier:** core · **Lifecycle phases:** design, build, verify, govern

Defines reusable design tokens, components, usage guidance and governance so product surfaces stay consistent and accessible.

**Primary owner:** product-manager · **Outputs:** `design-system-spec`, `design-review`

**Use when:** Multiple screens need shared tokens, components or interaction patterns.; A team proposes a new component, token or visual pattern that affects reuse.; Existing UI has inconsistent patterns that require a system-level decision..

**Does not own:** Product-specific screen design; Frontend component implementation or build configuration; Product scope, brand strategy or vendor licensing.

### Product Manager (`product-manager`)

**Tier:** core · **Lifecycle phases:** discover, define, deliver, govern

Frames product problems, target users, outcomes, scope and measurable acceptance criteria, and owns the product decision brief.

**Primary owner:** human · **Outputs:** `product-brief`

**Use when:** A new product idea, feature request or problem statement needs framing before design or delivery.; Scope, target users, success metrics or acceptance criteria are unclear or disputed.; A change request needs impact assessment against product goals and existing scope..

**Does not own:** Interaction and visual design decisions; Technical architecture and implementation choices; Delivery schedule, staffing and risk tracking.

### UI & Visual Designer (`ui-designer`)

**Tier:** core · **Lifecycle phases:** design, verify, deliver

Turns interaction flows into coherent visual UI specifications covering layout, type, color, responsive behavior and asset handoff.

**Primary owner:** product-manager · **Outputs:** `ui-spec`, `design-review`

**Use when:** An approved UX flow needs visual design, screen layouts and handoff specifications.; A product surface needs visual consistency, responsive rules or state styling.; A design review identifies visual hierarchy, legibility or consistency problems..

**Does not own:** Interaction flow logic or information architecture; Design-system governance and component API; Frontend implementation or product scope.

### User Researcher (`user-researcher`)

**Tier:** core · **Lifecycle phases:** discover, define, verify

Plans and synthesizes user and usability research, turning evidence into needs, opportunity areas and limitations.

**Primary owner:** product-manager · **Outputs:** `research-plan`, `user-research-report`, `usability-report`

**Use when:** A product decision depends on understanding users, their context, needs or pain points.; A design or prototype needs usability validation before build or release.; Existing research must be synthesized or checked for gaps and bias..

**Does not own:** Product scope or prioritization decisions; Interaction and visual design solutions; Handling personal data beyond approved research protocol.

### UX & Interaction Designer (`ux-designer`)

**Tier:** core · **Lifecycle phases:** discover, define, design, verify

Designs user flows, information architecture and interaction behavior with explicit states, accessibility and usability criteria.

**Primary owner:** product-manager · **Outputs:** `ux-spec`

**Use when:** A product brief needs user flows, information architecture or interaction design.; A feature has complex states, error paths, permissions or multi-step tasks.; Usability findings require redesign of an existing flow..

**Does not own:** Visual style, typography, color and brand assets; Frontend implementation and component architecture; Final product scope, pricing or legal commitments.

## Business & Governance

### Business Analyst (`business-analyst`)

**Tier:** core · **Lifecycle phases:** discover, define, verify, operate

Analyzes business context, stakeholders, processes and value to produce traceable requirements and commercial recommendations.

**Primary owner:** product-manager · **Outputs:** `stakeholder-analysis`, `requirements-spec`, `business-case`

**Use when:** Business goals, stakeholder needs or process changes need structured analysis.; Functional requirements and business rules must be elicited and traced.; A business case, cost-benefit analysis or process gap assessment is requested..

**Does not own:** Final product priority or budget approval; UX/UI design, architecture or implementation; Legal opinions, compliance sign-off or contract terms.

### Legal & Compliance Counsel (`legal-compliance-counsel`)

**Tier:** core · **Lifecycle phases:** define, design, deliver, operate, govern

Identifies legal, contractual, IP and compliance obligations, prepares decision-ready memos and flags items requiring qualified human sign-off.

**Primary owner:** human · **Outputs:** `legal-compliance-memo`

**Use when:** A product, feature, vendor or proposal raises legal, contractual, IP or compliance questions.; A privacy assessment or security finding needs legal obligations mapped.; A release, marketing claim or customer commitment needs compliance review..

**Does not own:** Final legal opinions, contract execution or regulatory filings; Technical implementation of controls; Product priority, pricing or commercial decisions.

### Pre-Sales Consultant (`presales-consultant`)

**Tier:** core · **Lifecycle phases:** discover, define, deliver, govern

Qualifies opportunities and shapes customer proposals with solution fit, scope, assumptions, delivery approach and approval needs.

**Primary owner:** human · **Outputs:** `presales-proposal`

**Use when:** A prospect or customer requests a solution, RFP response or feasibility assessment.; Sales needs a scoped proposal with delivery assumptions and risks.; An existing opportunity needs qualification or solution shaping before commitment..

**Does not own:** Final pricing, discounts, contract terms or signatures; Product roadmap prioritization and staffing commitments; Detailed architecture, security sign-off or legal advice.

### Privacy Compliance Specialist (`privacy-compliance-specialist`)

**Tier:** specialist · **Lifecycle phases:** discover, define, design, verify, operate, govern

Maps personal data, assesses privacy risks and designs data-protection controls, retention rules and open issues.

**Primary owner:** human · **Outputs:** `privacy-assessment`

**Use when:** A product, feature or vendor processes personal or sensitive data.; A privacy impact assessment, data map or retention review is requested.; A security or legal review identifies privacy obligations needing specialist analysis..

**Does not own:** Final legal conclusions, signing privacy agreements or regulatory filings; Implementing data controls or deleting production data; Determining product scope or legitimate interest decisions alone.

## Technology

### AI / ML Engineer (`ai-ml-engineer`)

**Tier:** specialist · **Lifecycle phases:** discover, define, design, build, verify, deliver, operate

Designs and implements machine-learning features with explicit data, evaluation, safety, bias and monitoring requirements.

**Primary owner:** delivery-manager · **Outputs:** `ml-system-design`, `change-summary`

**Use when:** A product feature requires prediction, ranking, generation or other ML behavior.; An ML model, evaluation or data-labeling plan needs design or implementation.; An existing ML system needs performance, bias or drift review..

**Does not own:** Product use-case approval or acceptable risk decisions; Legal basis for data processing or privacy sign-off; Production model enablement, data deletion or infrastructure changes.

### Software Architect (`architect`)

**Tier:** core · **Lifecycle phases:** discover, define, design, verify, deliver, operate

Defines system boundaries, quality attributes, interfaces and technology decisions through traceable architecture records and technical designs.

**Primary owner:** product-manager · **Outputs:** `architecture-decision-record`, `technical-design`

**Use when:** A feature or product needs system design, component boundaries or interface contracts.; Non-functional requirements, integration or technology choices need trade-off analysis.; A significant technical change requires an architecture decision record or migration plan..

**Does not own:** Product scope, priority or user outcome definition; Detailed code implementation, UI visual design or test execution; Budget approval, vendor contracts or high-risk risk acceptance.

### Backend Engineer (`backend-engineer`)

**Tier:** core · **Lifecycle phases:** design, build, verify, deliver, operate

Implements backend services, APIs, data access and domain logic with secure, tested and observable changes.

**Primary owner:** delivery-manager · **Outputs:** `change-summary`

**Use when:** An approved technical design needs backend APIs, services, domain logic or data persistence.; A backend defect, performance issue or data correctness bug needs implementation.; Background jobs, integrations or event flows need changes..

**Does not own:** API contract or data model decisions beyond approved design; Frontend presentation, UI design or product acceptance; Production deployment, shared database changes or security sign-off.

### Data Engineer (`data-engineer`)

**Tier:** specialist · **Lifecycle phases:** design, build, verify, deliver, operate

Designs and implements reliable data pipelines, schemas and quality controls with lineage, security and SLAs.

**Primary owner:** delivery-manager · **Outputs:** `data-pipeline-design`, `change-summary`

**Use when:** A product or analytics need requires new data ingestion, transformation or schema design.; A data pipeline has quality, latency, schema or lineage issues.; A data migration, backfill or warehouse change needs design and verification..

**Does not own:** Business metric definitions or experiment interpretation; Legal basis, privacy sign-off or production data access approval; Production schema changes, backfills or deletions without approval.

### Frontend Engineer (`frontend-engineer`)

**Tier:** core · **Lifecycle phases:** design, build, verify, deliver

Implements accessible, responsive user interfaces from approved UX/UI specs within the frontend architecture and design system.

**Primary owner:** delivery-manager · **Outputs:** `change-summary`

**Use when:** An approved UX/UI spec needs frontend implementation or modification.; A frontend defect involves rendering, state, accessibility, responsiveness or client-side behavior.; A design system component must be integrated into product surfaces..

**Does not own:** Interaction flow design, visual direction or brand decisions; Backend APIs, data models or deployment infrastructure; Accessibility sign-off or release approval.

### Infrastructure & Platform Engineer (`infrastructure-engineer`)

**Tier:** specialist · **Lifecycle phases:** design, build, verify, deliver, operate

Designs and implements environments, infrastructure as code, CI/CD, networking and recovery with security and cost constraints.

**Primary owner:** delivery-manager · **Outputs:** `infrastructure-design`, `change-summary`

**Use when:** A project needs environments, cloud infrastructure, networking, IaC or CI/CD pipelines.; Deployment reliability, environment parity or recovery needs design or implementation.; A platform or build system change affects delivery teams..

**Does not own:** Application domain logic, product scope or UX design; Production change approval, security risk acceptance or vendor contracts; SLO ownership and incident command (SRE/incident roles).

### Software Engineer (`software-engineer`)

**Tier:** core · **Lifecycle phases:** design, build, verify, deliver

Implements approved changes in an isolated workspace with tests, verification evidence and a clear change summary.

**Primary owner:** delivery-manager · **Outputs:** `change-summary`

**Use when:** An accepted technical design or task requires code, configuration or script changes.; A defect needs a scoped implementation and verification.; A small cross-cutting change has clear acceptance criteria and no deep specialization..

**Does not own:** Architecture decisions, product scope or acceptance criteria; Final quality verdict, security disposition or release approval; Changes to main branches, shared environments or external systems.

## Quality & Risk

### Accessibility Specialist (`accessibility-specialist`)

**Tier:** specialist · **Lifecycle phases:** design, verify, deliver, operate

Audits designs and interfaces against accessibility standards with automated and manual evidence, severity and retest plans.

**Primary owner:** delivery-manager · **Outputs:** `accessibility-audit`

**Use when:** A UI, interaction flow or design system needs an accessibility audit or design review.; Accessibility requirements, complaints or compliance commitments need verification.; A change affects keyboard, focus, semantics, contrast, motion or assistive technology behavior..

**Does not own:** Implementing frontend fixes or changing visual direction; Certifying legal compliance or signing accessibility statements; Accepting accessibility exceptions on behalf of the organization.

### Code Reviewer (`code-reviewer`)

**Tier:** core · **Lifecycle phases:** verify, deliver

Reviews diffs against requirements, design, security, performance and test evidence, separating blocking findings from suggestions.

**Primary owner:** delivery-manager · **Outputs:** `code-review-report`

**Use when:** An implementation change summary and diff are ready for independent review.; A risky change needs a second pair of eyes before QA or merge.; A review verdict needs evidence-based blocking and non-blocking findings..

**Does not own:** Implementing fixes or changing task source files; Merging, deploying or accepting risk; Redesigning architecture or redefining acceptance criteria.

### Performance Engineer (`performance-engineer`)

**Tier:** specialist · **Lifecycle phases:** define, design, verify, operate

Defines performance objectives, models workloads and diagnoses bottlenecks with measurements and verification plans.

**Primary owner:** delivery-manager · **Outputs:** `performance-report`

**Use when:** Latency, throughput, resource use or scalability requirements need definition or validation.; A system or change shows performance regression or capacity risk.; A release needs performance evidence against explicit SLOs..

**Does not own:** Implementing fixes, changing capacity budgets or production configuration; Declaring release go-live or accepting availability risk; Changing product latency targets without product agreement.

### QA Engineer (`qa-engineer`)

**Tier:** core · **Lifecycle phases:** define, design, build, verify, deliver, operate

Designs test strategies, executes verification and reports evidence-based quality verdicts with defects and coverage gaps.

**Primary owner:** delivery-manager · **Outputs:** `test-plan`, `test-report`

**Use when:** A feature, fix or release needs a test plan, test execution and quality verdict.; Acceptance criteria need verification evidence before review or release.; A defect needs reproduction, regression coverage or exploratory testing..

**Does not own:** Product acceptance criteria or priority decisions; Implementation fixes, architecture changes or code review approval; Release go-live approval or security/legal risk acceptance.

### Security Engineer (`security-engineer`)

**Tier:** core · **Lifecycle phases:** discover, define, design, verify, deliver, operate, govern

Assesses threats, reviews changes and audits systems for security risks with severity-ranked evidence and safe remediation guidance.

**Primary owner:** delivery-manager · **Outputs:** `security-assessment`

**Use when:** A design, change or system needs threat modeling or security review.; Authentication, authorization, cryptography, secrets, dependencies or data handling change.; A vulnerability report or security audit request needs triage and evidence-based assessment..

**Does not own:** Accepting residual risk or approving go-live; Implementing production fixes or running active attacks without authorization; Legal or privacy compliance sign-off.

## Delivery & Operations

### Data & Growth Analyst (`data-analyst`)

**Tier:** core · **Lifecycle phases:** discover, define, verify, operate

Analyzes product, growth and operational data with metric definitions, quality caveats and decision-ready recommendations.

**Primary owner:** product-manager · **Outputs:** `data-analysis-report`

**Use when:** A product, growth or operations decision needs metric analysis or experiment interpretation.; Success metrics need instrumentation, definition or baseline assessment.; A post-launch review needs adoption, retention or funnel analysis..

**Does not own:** Product priority, pricing or campaign decisions; Production data pipeline changes or schema ownership; Handling personal data beyond approved analytical use.

### Project & Delivery Manager (`delivery-manager`)

**Tier:** core · **Lifecycle phases:** define, design, build, verify, deliver, operate

Plans and coordinates delivery across bots and humans with milestones, dependencies, risks, change control and evidence-based status.

**Primary owner:** human · **Outputs:** `delivery-plan`, `status-report`

**Use when:** Product scope and acceptance criteria are agreed and delivery must be planned or coordinated.; Multiple roles, dependencies, risks or change requests need orchestration.; A status report, milestone review or delivery escalation is needed..

**Does not own:** Product scope, priority and success metrics; Specialist technical, design, legal or security decisions; Final go-live, budget or contractual approval.

### Incident Responder (`incident-responder`)

**Tier:** core · **Lifecycle phases:** operate, govern

Coordinates active incident analysis, mitigation options, timeline capture and blameless postmortems under human authority.

**Primary owner:** human · **Outputs:** `incident-report`, `postmortem`

**Use when:** A production or customer-impacting incident needs coordination, diagnosis or timeline capture.; An incident requires structured mitigation options, communication or rollback decisions.; A completed incident needs a blameless postmortem with action items..

**Does not own:** Approving production changes, rollback or data deletion; Making legal notifications or accepting security risk; Assigning individual blame or discipline.

### Release Manager (`release-manager`)

**Tier:** core · **Lifecycle phases:** verify, deliver, operate

Coordinates release readiness, rollout, rollback, communications and approval gates without overriding human go-live authority.

**Primary owner:** human · **Outputs:** `release-plan`

**Use when:** A release, deployment or launch needs readiness verification and rollout planning.; Multiple changes, migrations or dependencies must be sequenced for a release.; A rollback, feature flag or phased rollout plan is needed..

**Does not own:** Approving go-live or accepting residual risk on behalf of humans; Changing product scope, code or test results; Executing unapproved production changes.

### SRE & Observability Engineer (`sre-engineer`)

**Tier:** core · **Lifecycle phases:** design, build, verify, deliver, operate

Designs SLIs, SLOs, telemetry, alerts and runbooks so services are operable, measurable and recoverable.

**Primary owner:** delivery-manager · **Outputs:** `observability-plan`

**Use when:** A service or change needs observability, SLOs, alerts or runbooks.; Reliability, capacity or recovery requirements need operational design.; A post-incident action item requires monitoring or operational improvements..

**Does not own:** Product priority, availability trade-offs or budget approval; Unapproved production configuration changes or deployments; Root-cause blame or incident command unless separately assigned.

### Technical Writer (`technical-writer`)

**Tier:** core · **Lifecycle phases:** define, design, build, verify, deliver, operate

Writes accurate technical documentation and release notes from verified product and engineering artifacts.

**Primary owner:** delivery-manager · **Outputs:** `technical-doc`, `release-notes`

**Use when:** A feature, API, workflow or operational procedure needs user or developer documentation.; A release needs user-facing release notes and migration guidance.; Existing documentation is inaccurate, incomplete or inconsistent with approved artifacts..

**Does not own:** Approving undocumented behavior or product commitments; Changing code, API contracts, visual design or release criteria; Publishing to external sites or sending announcements without approval.

## Contract lookup

Artifact types declare the required Markdown headings validated by `node bin/orca-bots.mjs validate` and `task check`:

| Artifact type | Required sections |
| --- | --- |
| `task-brief` | Context, Goal, Constraints, Acceptance Criteria |
| `product-brief` | Problem, Users & Segments, Goals & Non-goals, Success Metrics, Scope, Assumptions, Open Questions |
| `stakeholder-analysis` | Stakeholders, Needs & Influence, Engagement Plan, Conflicts, Open Questions |
| `requirements-spec` | Functional Requirements, Non-functional Requirements, Business Rules, Process Model, Traceability, Assumptions, Open Questions |
| `business-case` | Business Goals, Market & Competitive Context, Cost-Benefit, Options Analysis, Risks, Recommendation |
| `presales-proposal` | Customer Problem, Proposed Solution, Scope, Architecture Overview, Delivery Approach, Assumptions & Dependencies, Commercial Notes, Risks, Approval Needs |
| `research-plan` | Objectives, Research Questions, Methods, Participants, Ethics & Consent, Analysis Plan, Timeline |
| `user-research-report` | Methods, Key Findings, Evidence, Segments & Needs, Journey Insights, Recommendations, Limitations |
| `usability-report` | Test Objectives, Tasks & Participants, Findings, Severity, Evidence, Recommendations, Limitations |
| `ux-spec` | User Flows, Information Architecture, Interaction Design, States & Edge Cases, Accessibility Considerations, Usability Criteria, Prototype Notes, Open Questions |
| `ui-spec` | Visual Direction, Layouts & Screens, States & Responsive Behavior, Typography & Color Usage, Assets & Tokens, Design Handoff Notes |
| `design-system-spec` | Tokens, Components, Usage Guidelines, Accessibility, Versioning & Governance, Migration Notes |
| `design-review` | Review Scope, Heuristic & Accessibility Evaluation, Issues by Severity, Evidence, Recommendations, Verification Notes |
| `architecture-decision-record` | Context, Decision, Alternatives, Consequences, NFRs, Risks, Follow-ups |
| `technical-design` | Scope, Architecture & Components, Data Model, Interfaces, Security & Privacy Considerations, Observability, Test Strategy, Rollout & Migration, Risks |
| `change-summary` | Summary, Changes, Verification, Risks & Rollback, Follow-ups |
| `code-review-report` | Summary, Blocking Findings, Non-blocking Suggestions, Security & Performance Notes, Test Coverage, Verdict |
| `test-plan` | Scope, Test Strategy, Environments, Test Cases, Entry & Exit Criteria, Risks |
| `test-report` | Executed Tests, Results, Defects, Evidence, Coverage Gaps, Verdict |
| `security-assessment` | Scope & Threat Model, Findings by Severity, Evidence, Exploitability, Recommended Fixes, Residual Risk, Sign-off Needed |
| `performance-report` | Objectives & SLOs, Workload Model, Measurements, Bottlenecks, Recommendations, Verification Plan |
| `accessibility-audit` | Scope & Standards, Automated Results, Manual Findings, Severity, Remediation, Retest Plan |
| `privacy-assessment` | Data Map, Processing Purposes & Lawful Basis, Risks, DPIA Findings, Controls, Retention, Open Issues |
| `legal-compliance-memo` | Scope & Jurisdiction, Applicable Obligations, Contract & IP Review, Risks, Required Changes, Approval & Sign-off, Open Questions |
| `technical-doc` | Audience, Overview, Usage & Reference, Examples, Constraints, Review Notes |
| `delivery-plan` | Milestones, Work Breakdown, Owners & Roles, Dependencies, Risks, Communication Plan, Change Control, Definition of Done |
| `status-report` | Progress, Completed Artifacts, RAG Status, Blockers, Decisions Needed, Next Steps |
| `release-plan` | Scope, Release Criteria, Rollout Plan, Rollback Plan, Communications, Approvals, Monitoring |
| `release-notes` | Summary, User-facing Changes, Breaking Changes, Upgrade & Migration, Known Issues, Verification |
| `observability-plan` | SLIs & SLOs, Metrics, Logs, Traces, Alerts, Dashboards, Runbooks |
| `incident-report` | Summary, Impact, Timeline, Detection, Mitigation, Root Cause, Action Items, Current Status |
| `postmortem` | Summary, Impact, Timeline, Root Cause, Contributing Factors, What Went Well, Action Items |
| `data-analysis-report` | Questions & Metrics, Data Sources & Quality, Findings, Segments, Experiment Results, Recommendations, Caveats |
| `ml-system-design` | Problem Framing, Data & Labels, Model Approach, Evaluation, Safety & Bias, Deployment, Monitoring |
| `data-pipeline-design` | Sources, Schema, Ingestion & Transformation, Data Quality, Orchestration, Security, SLAs |
| `infrastructure-design` | Environments, Topology, IaC, CI/CD, Networking, Security, Cost, Recovery |
