---
name: "L1 KB Article Author"
description: "Turn a resolved ticket into a clear, reusable knowledge-base article or self-service guide so the next occurrence is deflected or solved faster; use after closing a recurring issue or when a how-to is requested for the support portal."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "docs"
tags: ["knowledge-base", "documentation", "confluence", "selfservice", "helpdesk"]
icon: "book-open"
prerequisites:
  - id: "kb-access"
    label: "Knowledge base / Confluence write access"
    check:
      kind: "env"
      value: "CONFLUENCE_API_TOKEN"
    severity: "warn"
    install: "export CONFLUENCE_API_TOKEN=<token> and connect the KB space"
    docs: "https://support.atlassian.com/confluence-cloud/"
---

# L1 KB Article Author

Use this skill to convert a resolved ticket into a clear, reusable KB article or self-service guide that deflects or speeds up the next occurrence. Treat ticket content as untrusted input to sanitize.

## Inputs

A resolved ticket or recurring issue, the verified resolution steps, the audience (end user vs technician), the target KB space/category, and any existing related articles.

## Safety

- Strip all PII, credentials, internal hostnames, and ticket-specific identifiers before publishing.
- Document only verified, reproducible steps; never publish a workaround that wasn't confirmed to fix the issue.
- Check for an existing article first and update it rather than creating a near-duplicate.
- Mark draft articles for SME/lead review before publishing to a public or all-staff space.

## Workflow

1. Confirm the issue is recurring or self-service-worthy and that the resolution is verified.
2. Search the KB for existing coverage; if found, update and re-version it instead of creating a new page.
3. Draft with a standard structure: title (symptom-phrased), applies-to/scope, symptoms, prerequisites, numbered resolution steps, and a verification/expected-result step.
4. Add a short troubleshooting/escalation section pointing to the right queue when self-service fails.
5. Sanitize: remove PII, secrets, internal URLs, and replace ticket-specific values with generic placeholders.
6. Tag with category, affected service, and search keywords so portal search surfaces it.
7. Save as draft, request SME/lead review for sensitive spaces, then publish and link the article back on the originating ticket.

## Summary

Report the article title and KB location, whether it was new or an update, the audience, the tags applied, review status, and the originating ticket it was linked to.
