---
name: "L1 Access Provisioning"
description: "Fulfill approved access, group-membership, and license requests using least-privilege and segregation-of-duties checks; use when onboarding a user, granting app/shared-drive/group access, or assigning a software license from a ticket."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "support"
tags: ["iam", "provisioning", "onboarding", "rbac", "helpdesk"]
icon: "user-plus"
prerequisites:
  - id: "directory-admin"
    label: "Directory/group admin access"
    check:
      kind: "command"
      argv: ["az", "account", "show"]
    severity: "warn"
    install: "Sign in to the directory admin console (Entra/Okta/Google Admin)"
    docs: "https://learn.microsoft.com/entra/identity/role-based-access-control/"
  - id: "approval-record"
    label: "Documented access approval"
    check:
      kind: "env"
      value: "ACCESS_APPROVAL_REF"
    severity: "warn"
    install: "Reference the manager/owner approval ticket before provisioning"
---

# L1 Access Provisioning

Use this skill to fulfill approved access, group-membership, and license requests under least-privilege and segregation-of-duties rules. The approval is the gate; without it, do not provision.

## Inputs

The requester, the target user, the specific access requested (app, security group, shared drive, distribution list, license), the role/justification, and the documented approval reference.

## Safety

- Grant only what was explicitly approved; never add admin, owner, or wildcard rights to satisfy a vague request.
- Verify the approver is authorized for that resource and check segregation-of-duties conflicts before granting.
- Prefer role/group-based access over direct per-user grants so it stays auditable and revocable.
- Set an expiry or review date for temporary/contractor access; never grant standing access by default.

## Workflow

1. Confirm the approval exists, is current, and the approver owns or governs the requested resource.
2. Locate the target user and the exact group/app/license; confirm it matches the request wording.
3. Check for least-privilege fit and SoD conflicts (e.g., requester vs approver, finance-create vs finance-approve).
4. Apply the grant via the existing role/group rather than a bespoke per-user permission where possible.
5. For licenses, confirm an available seat and assign; for shared resources, set the minimum needed permission level.
6. Set an expiry/access-review date for temporary access and record it.
7. Verify the access works (have the user confirm or check effective permissions), then document what was granted, by whose approval, and the review date on the ticket.

## Summary

Report the user, the exact access granted, the approval reference and approver, the privilege level, any expiry/review date, and confirmation the access was verified.
