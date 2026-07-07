---
name: delivery-metrics-reporting
description: Use when reporting engineering delivery health such as lead time for changes or deployment frequency
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: codex
---

# Delivery Metrics Reporting (DORA) (Codex CLI)

## Overview

Computes the four DORA metrics — deployment frequency, lead time for changes, change failure rate, and MTTR — from git/CI history, presents them as a trend across multiple periods rather than a single snapshot, and keeps the report scoped to team/system health instead of individual performance.

## When to Use

- Leadership or the team asks for a delivery-health update and there's no repeatable way to produce the numbers.
- A single sprint's data point is at risk of being reported (or read) as a trend.
- Someone wants to use these metrics to evaluate an individual engineer instead of the system/process they're a proxy for.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (metrics are computed from git tag/commit history)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "install": "https://git-scm.com/downloads",
      "docs": "https://git-scm.com/doc"
    }
  ]
}
```

## Workflow

Run `git tag`/`git log` lookups and the companion script through Codex's sandboxed shell exec tool; draft the final report with `apply_patch`. Codex's sandbox has no network access to CI/incident-tracker APIs, so anything beyond git history needs to come from the user. Never hand-roll the diffing/pairing logic in prose when the script already does it.

1. Ask the user (or check `git tag -l`, `.github/workflows/`, or a deploy log) what "deploy" means in this repo — a tag, a release, a merge to a specific branch — and confirm the convention before computing anything; don't guess a tag pattern silently.
2. Run `python3 scripts/dora_lead_time.py --tag-pattern '<pattern>' --since <reporting-window-start>` via shell exec to get the lead-time-for-changes distribution. Read its output rather than re-deriving lead time by hand from `git log` timestamps.
3. Compute deployment frequency from the same tag list (`git for-each-ref --sort=creatordate refs/tags`) — count deploys per week/month over the window.
4. Ask the user for CI/incident data (failed deploy runs, rollback tags, incident timestamps) to compute change failure rate and MTTR — there is no CI/incident-tracker API reachable from inside the sandbox, so don't fabricate these numbers if the user can't supply them; report them as "not available this period" instead.
5. Write the report via `apply_patch`, showing each metric as a trend across multiple periods (not a single number), scoped to the team/system rather than any individual, and with measurement gaps called out explicitly.
6. Before finalizing, scan the draft for any sentence that ties a number to a specific engineer's name — remove it; that's a misuse of these metrics that this skill should never produce.

## Common Mistakes

- Re-implementing the tag-diffing/lead-time math inline instead of running `scripts/dora_lead_time.py` — the script already handles tag ordering, non-merge commit filtering, and distribution stats correctly.
- Reporting a single sprint's lead time as "the" lead time instead of a distribution or trend.
- Letting change-failure-rate or MTTR numbers get fabricated when the user has no CI/incident data to share — say the data isn't available instead.
- Writing an individual engineer's name next to a lead-time or deploy-frequency number anywhere in the draft.
