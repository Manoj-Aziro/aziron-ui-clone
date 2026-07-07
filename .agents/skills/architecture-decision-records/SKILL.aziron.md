---
name: architecture-decision-records
description: Use when a notable technical decision needs to be recorded with its rationale and tradeoffs
category: architecture
kit: architect
role: Architect
provider: aziron
---

# Architecture Decision Records (Aziron)

## Overview

Uses `adr-tools` to create, number, and link Architecture Decision Records (ADRs) so notable technical decisions and their rationale/tradeoffs are captured in a durable, versioned, greppable format instead of living only in chat history or someone's memory. `aziron skill install architecture-decision-records` already ran the `git` (block) and `adr-tools` (warn) prechecks below before this skill was deployed.

## When to Use

- A technical decision (framework choice, data store, protocol, deprecation) has real tradeoffs and will be questioned later — "why did we do it this way?"
- A previous decision needs to be superseded because circumstances changed.
- Onboarding a new team member and there's no written record of why the architecture looks the way it does.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (ADRs are committed to the repo history)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "adr-tools",
      "label": "adr-tools installed (adr new / adr list)",
      "check": {"kind": "binary", "value": "adr"},
      "severity": "warn",
      "install": "https://github.com/npryce/adr-tools#installation",
      "docs": "https://github.com/npryce/adr-tools",
      "setup": [
        {"id": "install-adr-tools", "label": "Install adr-tools (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "adr-tools"]}
      ]
    }
  ]
}
```

If the `adr-tools` warning fired during install, run the offered setup step (`brew install adr-tools`) or fall back to the hand-written template described in the workflow below — either path is fine, `adr-tools` is a convenience, not a hard dependency.

## Workflow

1. If `adr-tools` wasn't installed at check time, either run the offered setup step now or plan to hand-author the ADR from the standard template (see below).
2. Initialize the ADR directory once per repo, if not already done: `adr init` (defaults to `doc/adr/`).
3. Review the running history first: `adr list` prints every existing ADR in order, so you can confirm nothing already covers this decision.
4. Create the new record: `adr new "<Title of the decision>"` — numbers it sequentially and opens the templated Markdown file.
5. Fill in Context, Decision, and Consequences honestly — including the negative consequences, not just the upside.
6. If this supersedes an earlier decision: `adr new -s <old-ADR-number> "<Title of new decision>"` links both records automatically.
7. Commit the new ADR file(s) alongside the code change they justify, or in their own PR if the decision predates implementation.

Without adr-tools installed: copy the standard Michael Nygard ADR template by hand into `doc/adr/NNNN-title.md`, numbering sequentially yourself, and grep the directory instead of `adr list`.

## Common Mistakes

- Writing the Decision section but skipping Consequences, or only listing upside — the value of an ADR is the honest tradeoff record, not a decision announcement.
- Editing an old ADR in place to reflect a new decision — ADRs are immutable once accepted; supersede them with a new one instead.
- Creating an ADR after the code has already shipped and backfilling rationale from memory — write it while the tradeoffs are fresh.
- Treating the `warn`-severity `adr-tools` check as blocking install — it isn't; hand-authoring from the template is an accepted fallback.
