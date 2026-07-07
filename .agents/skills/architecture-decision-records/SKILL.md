---
name: architecture-decision-records
description: Use when a notable technical decision needs to be recorded with its rationale and tradeoffs
category: architecture
kit: architect
role: Architect
---

# Architecture Decision Records

## Overview

Uses `adr-tools` to create, number, and link Architecture Decision Records (ADRs) so notable technical decisions and their rationale/tradeoffs are captured in a durable, versioned, greppable format instead of living only in chat history or someone's memory.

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

`git` blocks — ADRs without version control aren't durable. `adr-tools` only warns: an ADR can be hand-written from the same template when the tool isn't installed, it's just less convenient.

## Workflow

1. Initialize the ADR directory once per repo, if not already done: `adr init` (defaults to `doc/adr/`; pass a path to use a different location).
2. Review the running history before deciding anything: `adr list` prints every existing ADR in order, so you can confirm nothing already covers this decision or partially conflicts with it.
3. Create the new record: `adr new "<Title of the decision>"` — this numbers it sequentially and opens the templated Markdown file.
4. Fill in the templated sections honestly: Context (what forces are at play), Decision (what you're doing and why), Consequences (what becomes easier and what becomes harder as a result) — include the negative consequences, not just the upside.
5. If this decision replaces an earlier one, supersede it: `adr new -s <old-ADR-number> "<Title of new decision>"` links both records automatically; use `adr link` to link two existing ADRs that aren't in a supersede relationship.
6. Commit the new ADR file(s) alongside the code change they justify, or in their own PR if the decision predates implementation.

Without adr-tools installed: copy the standard Michael Nygard ADR template by hand into `doc/adr/NNNN-title.md`, numbering sequentially yourself, and grep the directory instead of `adr list`.

## Common Mistakes

- Writing the Decision section but skipping Consequences, or only listing upside — the value of an ADR is the honest tradeoff record, not a decision announcement.
- Editing an old ADR in place to reflect a new decision — ADRs are immutable once accepted; supersede them with a new one instead.
- Creating an ADR after the code has already shipped and backfilling rationale from memory — write it while the tradeoffs are fresh, ideally before or during implementation.
- Skipping `adr list` before starting — duplicating a decision that's already recorded, or missing that this contradicts an existing ADR.
