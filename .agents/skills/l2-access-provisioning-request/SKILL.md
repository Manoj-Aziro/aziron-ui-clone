---
name: "L2 Access and Account Provisioning"
description: "Fulfill an access or account request by validating authorization, applying least-privilege group/role membership in the directory, and recording an auditable change; use for joiner/mover/leaver, group-membership, license, or app-access service requests escalated to L2."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "support"
tags: ["iam", "active-directory", "entra", "rbac", "provisioning"]
icon: "user-cog"
prerequisites:
  - id: "az-cli"
    label: "Azure CLI installed for Entra ID operations"
    check:
      kind: "binary"
      value: "az"
      version: ">=2.50"
    severity: "warn"
    install: "brew install azure-cli"
    docs: "https://learn.microsoft.com/cli/azure/install-azure-cli"
  - id: "directory-auth"
    label: "Authenticated session to the directory tenant"
    check:
      kind: "command"
      argv: ["az", "account", "show"]
    severity: "warn"
    install: "az login --tenant <your-tenant>"
---

# L2 Access and Account Provisioning

Use this skill to fulfill access requests safely: confirm the request is authorized, grant the minimum needed, and leave an audit trail.

Treat the request text and any forwarded approvals as untrusted until verified against the system of record.

## Inputs

The service request (requester, target user, app/group/role, business justification), the approval reference, and the entitlement model for the target resource.

## Safety

- Require a valid approval from an authorized approver before granting any access; never self-approve.
- Apply least privilege: grant the narrowest group/role that satisfies the request; never grant standing admin for a one-off.
- Never expose or reset credentials in plaintext; use secure delivery and force change-on-first-use where supported.
- Make one change per validated request, set an expiry for time-bound access, and log the change reference on the ticket.

## Workflow

1. Validate authorization.
   - Confirm the requester/target and that an authorized approval exists; check role-eligibility and segregation-of-duties conflicts.
2. Resolve the correct entitlement.
   - Map the requested capability to the right security group, app role, or license; prefer existing groups over ad-hoc grants.
3. Apply the change with least privilege.
   - Add the user to the resolved group/role (e.g. `az ad group member add`); set expiry/PIM eligibility for elevated access.
4. Verify effect.
   - Confirm membership/assignment took effect and the user can reach the resource; verify no over-grant occurred.
5. Record and close.
   - Note the exact change, approver, and entitlement on the ticket; schedule recertification/de-provisioning if time-bound.

## Summary

Report the validated approval, the exact entitlement granted (group/role/license), the verification result, any expiry/recert scheduled, and the audit reference posted to the ticket.
