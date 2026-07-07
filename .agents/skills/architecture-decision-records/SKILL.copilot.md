---
name: architecture-decision-records
description: Use when a notable technical decision needs to be recorded with its rationale and tradeoffs
category: architecture
kit: architect
role: Architect
provider: copilot
---

# Architecture Decision Records (GitHub Copilot)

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

Run `adr`/`git` commands through the VS Code integrated terminal ("Run in Terminal"); open the generated Markdown file in the editor to fill in its sections.

1. Check `adr --version` in the terminal; if it's missing, ask the user whether to install it (`brew install adr-tools`) or use the hand-written template fallback below.
2. Review history first: `adr list` in the terminal, and skim existing files in `doc/adr/` in the file explorer so the new record doesn't duplicate or contradict one already there.
3. Create the record: `adr new "<Title of the decision>"`.
4. Fill in Context, Decision, and Consequences in the editor, grounded in the actual workspace code/discussion — write the negative consequences too, not just upside.
5. If superseding an earlier ADR: `adr new -s <old-ADR-number> "<Title of new decision>"`.
6. Commit via the terminal alongside the related code change, or in its own PR if the decision predates implementation.

Without adr-tools: create `doc/adr/NNNN-title.md` by hand in the editor from the standard Michael Nygard template, numbering it one past the highest existing file in the directory.

## Common Mistakes

- Writing the Decision section but skipping Consequences, or only listing upside — the value of an ADR is the honest tradeoff record.
- Editing an old ADR file in place instead of creating a new one that supersedes it — ADRs are immutable once accepted.
- Letting inline code-completion suggestions write generic Context/Consequences text instead of grounding them in the real decision.
- Skipping the `adr list` / directory review step and duplicating a decision that's already recorded.
