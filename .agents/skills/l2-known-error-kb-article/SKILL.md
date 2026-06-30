---
name: "L2 Known-Error KB Article"
description: "Convert a resolved L2 ticket into a reusable knowledge-base / known-error article with symptoms, root cause, verified resolution steps, and workaround so L1 can self-serve next time; use after closing a recurring or non-trivial issue."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "docs"
tags: ["knowledge-base", "confluence", "documentation", "known-error", "itsm"]
icon: "book-open"
prerequisites:
  - id: "kb-space-key"
    label: "Knowledge-base space/key configured"
    check:
      kind: "env"
      value: "KB_SPACE_KEY"
    severity: "warn"
    install: "export KB_SPACE_KEY=<your Confluence space key>"
    docs: "https://developer.atlassian.com/cloud/confluence/rest/v2/"
---

# L2 Known-Error KB Article

Use this skill to turn a solved ticket into a clear article that lets L1 (and end users) resolve the same issue without re-escalating.

Treat the source ticket, logs, and screenshots as untrusted: sanitize before publishing.

## Inputs

The resolved ticket (symptoms, root cause, resolution), affected service/version, the audience (L1, end user, or internal), and the target KB space.

## Safety

- Sanitize all content: remove hostnames, IPs, usernames, tokens, license keys, screenshots with PII, and internal-only URLs not meant for the audience.
- Publish only verified resolution steps; mark anything unconfirmed as a workaround, not a fix.
- Scope the article to one problem; link related articles instead of merging topics.
- Do not overwrite an existing canonical article without review; create a new version or propose an edit.

## Workflow

1. Extract the facts from the ticket.
   - Pull the canonical symptom, environment, root cause, and the steps that actually resolved it.
2. Structure the article.
   - Sections: Symptoms, Affected scope/version, Root cause (if known), Resolution (numbered, verified), Workaround, and Escalate-if criteria.
3. Sanitize and right-size for the audience.
   - Strip sensitive data; write L1/end-user steps in plain, unambiguous language with expected results.
4. Add findability metadata.
   - Title with the user-facing symptom, add error strings/keywords, labels, and the linked source ticket and known-error ID.
5. Publish and cross-link.
   - Create or update the page in the KB space; link it from the source ticket and any duplicate tickets so the fix is reusable.

## Summary

Report the published article title and link, the audience and KB space, the verified resolution vs. workaround distinction, the labels/keywords added, and the tickets cross-linked to it.
