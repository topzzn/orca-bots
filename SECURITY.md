# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |

## Reporting a vulnerability

Do not open a public issue for a vulnerability, leaked secret or exploitable
prompt/agent boundary bypass. Use the private security advisory feature of the
published repository, or contact the maintainers privately before disclosure.
Include the affected bot, workflow, schema or adapter, a minimal reproduction
and the observed impact. Never include live credentials or third-party
personal data in a report.

## Scope

Reports are relevant when they concern:

- permission-tier or approval-protocol bypasses;
- secret leakage in templates, artifacts, examples, logs or installer backups;
- unsafe shell or path handling in the repository tooling;
- untrusted content in artifacts or external issues being treated as
  instructions; or
- adapter behavior that writes Orca-owned files or overwrites data without a
  backup.

General model quality issues and rubric disagreements should use normal issues
with the evaluation evidence.
