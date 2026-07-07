---
name: delivery-metrics-reporting
description: Use when reporting engineering delivery health such as lead time for changes or deployment frequency
category: engineering-management
kit: engineering-manager
role: Engineering Manager
provider: aziron
---

# Delivery Metrics Reporting (DORA) (Aziron)

## Overview

Computes the four DORA metrics — deployment frequency, lead time for changes, change failure rate, and MTTR — from git/CI history, presents them as a trend across multiple periods rather than a single snapshot, and keeps the report scoped to team/system health instead of individual performance. `aziron skill install delivery-metrics-reporting` already ran the `binary:git` precheck below before this skill was deployed — this document is what to do next.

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

`git` is the only hard prerequisite: deployment frequency and lead time for changes are both derivable from tag/commit history alone. Change failure rate and MTTR are richer with CI/incident-tracker data, but this skill treats that as optional enrichment, not a blocker — note the gap in the report rather than skipping the metric entirely.

## Workflow

1. Confirm what "deploy" means in this repo — a git tag, a GitHub release, a merge to a specific branch, a CI "deploy" job — and pick one consistent signal; the whole calculation depends on it, and switching definitions between reporting periods makes trend lines meaningless.
2. Run the companion script to compute lead time for changes from real git history: `python3 scripts/dora_lead_time.py --tag-pattern 'v*' --since <reporting-window-start>`. It pairs each deploy tag with the non-merge commits it carries since the previous matching tag and reports the merge-to-deploy time as a distribution (min/median/p90/max), not just a mean — see `scripts/dora_lead_time.py` for the full logic.
3. Compute deployment frequency from the same tag/release history (count of deploys per week or month over the reporting window).
4. Pull change failure rate and MTTR from CI/incident data if available (failed deploy runs or rollback/hotfix tags for failure rate; incident-open-to-resolved timestamps for MTTR). If no incident tracker is wired up, say so explicitly rather than omitting the metric silently.
5. Plot each metric as a trend line across multiple reporting periods (e.g. the last 6 months), not a single current-period number — one good or bad period reads very differently in context, and single points can't show direction.
6. Present the report at the team/system level (this pipeline, this service) and do not attribute individual lead-time or deploy numbers to specific engineers in the writeup or the meeting; note any measurement gaps alongside the numbers so they aren't mistaken for more precise than they are.

## Common Mistakes

- Reporting a single sprint's lead time as "the" lead time instead of a distribution or trend — these metrics are volatile period to period.
- Using deploy frequency or lead time in a 1:1 or performance review as an individual's stat — DORA metrics measure the team/system's delivery pipeline, not a person.
- Picking a different definition of "deploy" each reporting period (tags one quarter, merges to main the next) — makes trend lines meaningless.
- Averaging away the skew — lead time distributions are usually long-tailed; a mean hides that most changes ship fast but a few take weeks.
