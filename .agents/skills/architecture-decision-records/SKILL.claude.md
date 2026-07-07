---
name: architecture-decision-records
description: Use when a notable technical decision needs to be recorded with its rationale and tradeoffs
category: architecture
kit: architect
role: Architect
provider: claude
---

# Architecture Decision Records (Claude Code)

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

## Workflow

Use the Bash tool for every `adr`/`git` command. Use Read to check the ADR directory's existing entries before creating a new one. Only use Write directly if `adr` isn't installed and the ADR has to be hand-authored from the template.

1. Run `command -v adr` via Bash; if it's missing, tell the user and either offer to install it (`brew install adr-tools`) or fall back to the hand-written template path below — don't silently invent a different tool.
2. If present, review history first: `adr list`. Also use Read on the existing files in `doc/adr/` (or wherever `adr init` pointed) so the new record doesn't duplicate or contradict one already there.
3. Create the record: `adr new "<Title of the decision>"`.
4. Use Edit to fill in Context, Decision, and Consequences based on the actual codebase/discussion, not a generic template filler — write the negative consequences too, don't only list upside.
5. If superseding an earlier ADR: `adr new -s <old-ADR-number> "<Title of new decision>"`.
6. Commit via Bash alongside the related code change, or note to the user that it should go in its own PR if the decision predates implementation.

Without adr-tools: use Write to create `doc/adr/NNNN-title.md` by hand from the standard Michael Nygard template, numbering it one past the highest existing file in the directory (found via Read/`ls`).

## Common Mistakes

- Writing the Decision section but skipping Consequences, or only listing upside — the value of an ADR is the honest tradeoff record.
- Editing an old ADR file in place instead of creating a new one that supersedes it — ADRs are immutable once accepted.
- Generating generic Context/Consequences text without first reading the actual code or discussion that motivated the decision.
- Skipping the `adr list` / directory review step and duplicating a decision that's already recorded.
