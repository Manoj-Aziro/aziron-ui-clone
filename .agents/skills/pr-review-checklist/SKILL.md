---
name: pr-review-checklist
description: Use when reviewing a pull request for code quality, security, and style before approval
category: pr-review-rca
kit: pr-review-rca
role: PR Reviewer / RCA Analyst
---

# PR Review Checklist

## Overview

Works through a pull request's actual diff against a repeatable checklist — tests, debug leftovers, naming/consistency, security-sensitive changes — and turns findings into actionable inline review comments instead of a single vague approval or rejection.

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

`git` blocks — there's no reviewing a diff without it. `gh` only warns: not every reviewer drives PRs from the CLI, and the checklist below still works reading the diff in the web UI, falling back to `git fetch`/`git diff` for the commands that assume `gh`.

## Workflow

1. Fetch the PR's real content, not just its description: `gh pr view <number> --json title,body,author,baseRefName,headRefName,files` and `gh pr diff <number>`. Without `gh`, use `git fetch origin pull/<number>/head:pr-<number> && git diff origin/<base>...pr-<number>`.
2. Work through the diff against the checklist:
   - Tests included for new or changed behavior, not just for the happy path.
   - No leftover debug code — stray `console.log`/`print`, commented-out blocks, `TODO`/`FIXME` markers added by this PR, temporary feature flags left hardcoded on.
   - Naming and style consistent with the surrounding code, not just internally consistent within the new lines.
   - Error handling doesn't silently swallow failures (empty `catch`/`except`, ignored return values on fallible calls).
3. Flag security-sensitive changes explicitly, even when everything else looks clean: authentication/authorization checks, input validation, secrets or credentials, new dependencies, anything touching payment or PII code paths.
4. Check the PR description and linked issue against what the diff actually does — call out scope creep (unrelated changes bundled in) or missing context (no explanation for a non-obvious change).
5. Leave actionable, inline comments tied to specific lines rather than one summary comment: `gh pr review <number> --comment --body "..."` for non-blocking notes, `gh pr review <number> --request-changes --body "..."` when a blocking issue from the checklist is present.
6. Only approve (`gh pr review <number> --approve`) once blocking items are resolved or the author has explicitly acknowledged and addressed them.

## Common Mistakes

- Approving based on the PR description alone without reading the actual diff.
- Leaving only a single summary comment instead of comments tied to specific lines, so it's unclear which finding is blocking.
- Skipping the security pass on "small" PRs — a one-line change to an auth check is exactly the kind of small diff that hides a real vulnerability.
- Nitpicking style while missing that no test was added for new behavior.
- Approving with unresolved `TODO`/`FIXME` markers or debug logging still present in the diff.
