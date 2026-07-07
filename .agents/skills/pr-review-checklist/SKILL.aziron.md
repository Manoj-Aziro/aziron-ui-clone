---
name: pr-review-checklist
description: Use when reviewing a pull request for code quality, security, and style before approval
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
provider: aziron
---

# PR Review Checklist (Aziron)

## Overview

Works through a pull request's actual diff against a repeatable checklist — tests, debug leftovers, naming/consistency, security-sensitive changes — and turns findings into actionable inline review comments instead of a single vague approval or rejection. `aziron skill install pr-review-checklist` already ran the `binary:git` precheck (and warned if `gh` was missing) before this skill was deployed.

## When to Use

- A PR is opened or updated and needs review before merge.
- A reviewer wants a repeatable checklist instead of an ad hoc skim of the diff.
- Security-sensitive code (auth, input handling, secrets, dependencies) is touched and needs explicit sign-off before approval.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to inspect commits and diffs locally)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "gh-cli",
      "label": "GitHub CLI (gh) installed and authenticated",
      "check": {"kind": "binary", "value": "gh"},
      "severity": "warn",
      "install": "https://cli.github.com/",
      "docs": "https://cli.github.com/manual/gh_pr_review",
      "setup": [
        {"id": "gh-auth", "label": "Authenticate gh", "kind": "command", "argv": ["gh", "auth", "login"]}
      ]
    }
  ]
}
```

The `git` prerequisite blocks install; `gh` only warns and offers the `gh auth login` setup step interactively through `aziron skill install`'s prompt flow. If `gh` was skipped, fall back to the web UI or `git fetch`/`git diff` for the steps below that assume it.

## Workflow

1. If the `gh` warning fired during install, either run the offered `gh auth login` setup step now or plan to review via the web UI / raw `git diff` instead.
2. Fetch the PR's real content, not just its description: `gh pr view <number> --json title,body,author,baseRefName,headRefName,files` and `gh pr diff <number>`. Without `gh`, use `git fetch origin pull/<number>/head:pr-<number> && git diff origin/<base>...pr-<number>`.
3. Work through the diff against the checklist:
   - Tests included for new or changed behavior, not just for the happy path.
   - No leftover debug code — stray `console.log`/`print`, commented-out blocks, `TODO`/`FIXME` markers added by this PR, temporary feature flags left hardcoded on.
   - Naming and style consistent with the surrounding code, not just internally consistent within the new lines.
   - Error handling doesn't silently swallow failures (empty `catch`/`except`, ignored return values on fallible calls).
4. Flag security-sensitive changes explicitly, even when everything else looks clean: authentication/authorization checks, input validation, secrets or credentials, new dependencies, anything touching payment or PII code paths.
5. Check the PR description and linked issue against what the diff actually does — call out scope creep or missing context.
6. Leave actionable, inline comments tied to specific lines: `gh pr review <number> --comment --body "..."` for non-blocking notes, `gh pr review <number> --request-changes --body "..."` for blocking issues. Only approve (`gh pr review <number> --approve`) once those are resolved or acknowledged.

## Common Mistakes

- Treating the `warn`-severity `gh` check as "review is ready" — a warning means the skill installed, not that `gh pr` commands will work.
- Approving based on the PR description alone without reading the actual diff.
- Leaving only a single summary comment instead of comments tied to specific lines, so it's unclear which finding is blocking.
- Skipping the security pass on "small" PRs — a one-line change to an auth check is exactly the kind of small diff that hides a real vulnerability.
- Approving with unresolved `TODO`/`FIXME` markers or debug logging still present in the diff.
