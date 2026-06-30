---
name: "L1 Password and MFA Reset"
description: "Verify identity and walk through resetting a locked account, expired password, or broken MFA enrollment following least-privilege and audit rules; use when a user is locked out, can't sign in, lost their authenticator, or needs an MFA re-enroll."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "support"
tags: ["identity", "mfa", "password", "iam", "helpdesk"]
icon: "key-round"
prerequisites:
  - id: "idp-admin"
    label: "IdP admin console access (Entra/Okta/Google)"
    check:
      kind: "command"
      argv: ["az", "account", "show"]
    severity: "warn"
    install: "Sign in to the identity admin console or run `az login`"
    docs: "https://learn.microsoft.com/entra/identity/"
  - id: "verify-runbook"
    label: "Identity-verification runbook present"
    check:
      kind: "file"
      value: "~/runbooks/identity-verification.md"
    severity: "warn"
    install: "Place the org identity-verification runbook at the expected path"
---

# L1 Password and MFA Reset

Use this skill to safely recover a user locked out of their account, with an expired password, or a broken MFA factor. Identity verification is mandatory before any change.

## Inputs

The affected user, the account/email, the symptom (lockout, expired password, lost phone, new device, MFA prompt loop), and the org's identity-verification policy.

## Safety

- Verify the requester's identity per the org runbook (callback, manager confirm, secondary factor) before resetting anything; never trust the ticket alone.
- Never send a permanent password over chat or email; issue a temporary credential that forces change at next sign-in.
- Never disable MFA org-wide or remove all factors silently; re-enroll, and log every factor change.
- Do not reset accounts you cannot tie to a verified human; escalate suspected account-takeover to security immediately.

## Workflow

1. Confirm the symptom and locate the account in the IdP admin console.
2. Verify identity using the approved method and record how it was verified in the ticket.
3. For lockout: clear the lock, confirm no anomalous sign-in alerts, and have the user retry.
4. For password: issue a temporary password with force-change-on-next-login, deliver via the approved out-of-band channel, and confirm successful sign-in.
5. For MFA: revoke the lost/compromised factor, send a fresh enrollment link, and watch the user complete re-enrollment.
6. Check for signs of compromise (impossible-travel, mass mail rules, unfamiliar devices); if present, stop and escalate to security.
7. Document the action, verification method, and outcome on the ticket, then confirm resolution with the user.

## Summary

Report the account acted on, the verification method used, the specific reset performed, confirmation the user regained access, and any security flags escalated.
