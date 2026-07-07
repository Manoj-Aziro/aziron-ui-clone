---
name: architecture-decision-records
description: Use when a notable technical decision needs to be recorded with its rationale and tradeoffs
category: architecture
kit: architect
role: Architect
provider: codex
---

# Architecture Decision Records (Codex CLI)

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

Run `adr`/`git` via Codex's sandboxed shell exec tool; create/edit files with `apply_patch`. `adr-tools` may not be present in the sandbox and installing new packages might not be permitted — the hand-written fallback below covers that case.

1. Check `command -v adr` via shell exec. If missing and installing it isn't possible inside the sandbox, use the hand-written template fallback below instead of blocking on the tool.
2. If present, review history first: `adr list`, and read existing files in `doc/adr/` so the new record doesn't duplicate or contradict one already there.
3. Create the record: `adr new "<Title of the decision>"`.
4. Use `apply_patch` to fill in Context, Decision, and Consequences based on the actual code/discussion present in the sandbox — include the negative consequences, not just upside.
5. If superseding an earlier ADR: `adr new -s <old-ADR-number> "<Title of new decision>"`.
6. Commit locally via shell exec alongside the related code change, or note it should go in its own PR if the decision predates implementation.

Without adr-tools: use `apply_patch` to create `doc/adr/NNNN-title.md` from the standard Michael Nygard template, numbering it one past the highest existing file found via shell exec (`ls doc/adr/`).

## Common Mistakes

- Writing the Decision section but skipping Consequences, or only listing upside — the value of an ADR is the honest tradeoff record.
- Editing an old ADR file in place instead of creating a new one that supersedes it — ADRs are immutable once accepted.
- Assuming `adr-tools` can be installed mid-sandbox-session without checking whether the sandbox allows it — fall back to the hand-written template instead of stalling.
- Skipping the `adr list` / directory review step and duplicating a decision that's already recorded.
