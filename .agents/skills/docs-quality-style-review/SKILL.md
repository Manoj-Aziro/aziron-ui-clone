---
name: "Docs Quality & Style Review"
description: "Reviews documentation for style-guide compliance, readability, broken links, and outdated references, then proposes precise fixes. Use before merging a docs PR, during a periodic content audit, or when a page is flagged as confusing or stale."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["linting", "style", "review", "vale"]
icon: "spell-check"
prerequisites:
  - id: "vale-binary"
    label: "Vale prose linter installed"
    check:
      kind: "binary"
      value: "vale"
      version: ">=2.0"
    severity: "warn"
    install: "brew install vale  # or see docs"
    docs: "https://vale.sh/docs/vale-cli/installation/"
  - id: "vale-config"
    label: "Vale config / style rules present"
    check:
      kind: "file"
      value: ".vale.ini"
    severity: "warn"
    install: "Create .vale.ini and a styles/ dir, or run `vale sync` to pull a packaged style."
---

# Docs Quality & Style Review
Use this skill to audit one or more docs pages for correctness, style-guide compliance, readability, and link health, returning a prioritized, line-referenced fix list rather than a vague critique.

## Inputs
- The files or directory to review (Markdown/MDX/rST), or a docs PR diff.
- The applicable style guide (`.vale.ini` + styles, or a named guide like Google/Microsoft Writing Style).
- Optional: target reading level, terminology/glossary file, and whether to apply fixes or only propose them.

## Safety
- Default to proposing edits; only apply changes in-place when explicitly approved, and never alter technical meaning while improving prose.
- Preserve code samples, command output, and front matter verbatim unless a defect is confirmed.
- Do not break existing anchors, slugs, or cross-references when rewording headings.

## Workflow
1. Run `vale <files>` (and any repo-configured markdownlint) to collect mechanical style and grammar violations with line numbers.
2. Check link health: validate internal cross-references resolve to existing files/anchors and flag external links for verification; list every broken target.
3. Scan for staleness signals — version numbers, deprecated API names, outdated screenshots/CLI flags, and TODO/FIXME markers — and cross-check against the current codebase or spec where available.
4. Assess readability and structure: heading hierarchy, sentence length, passive voice, undefined jargon, and terminology consistency against the glossary.
5. Produce a prioritized findings list (Blocker / Major / Minor) with file:line, the problem, and a concrete suggested rewrite for each.
6. If approved, apply the high-confidence fixes and re-run the linters to confirm zero regressions.

## Summary
Reports a triaged findings list with file:line references and suggested rewrites, link-health and staleness results, the lint pass/fail status, and which fixes were applied.
