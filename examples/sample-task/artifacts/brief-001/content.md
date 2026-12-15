# Workspace Invitation Product Brief

## Problem

Workspace admins currently add members manually and cannot delegate invitations, which slows onboarding and obscures who granted access.

## Users & Segments

Primary users are workspace admins at 10 to 50 person teams. Invitees are teammates with an existing or new account. Owners inherit admin invitation rights.

## Goals & Non-goals

Goals: let admins invite teammates by email with a selected role, track invite status and preserve an audit trail.

Non-goals: public invite links, bulk domain capture, guest billing changes and custom role creation.

## Success Metrics

- Invitation completion rate: at least 60% of sent invitations accepted within 72 hours, measured from audit events.
- Time to add five teammates: reduced from the baseline manual flow to under five minutes in usability testing.
- Zero high-severity security findings on invitation token handling.

## Scope

In scope: create invitation, choose member role, accept or reject invitation, expire after 72 hours, resend once, audit event for create/accept/revoke.

Out of scope: link sharing, SCIM provisioning and bulk CSV import.

## Assumptions

- Existing authentication and email delivery can be reused.
- Role permissions are already enforced server-side.
- Existing members who receive invitations are handled according to the open question below.

## Open Questions

- Should an existing workspace member who receives an invite be switched to the invited role automatically? Owner: product-manager. Blocking: yes, needed before finalizing the acceptance flow.
