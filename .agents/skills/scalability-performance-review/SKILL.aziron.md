---
name: scalability-performance-review
description: Use when a system needs a load/scalability review before a major traffic event
category: architecture
kit: architect
role: Architect
provider: aziron
---

# Scalability & Performance Review (Aziron)

## Overview

Builds a realistic load profile from production traffic patterns, runs it against staging with k6, and identifies the actual bottleneck — not a guessed one — before a launch, sale, or other major traffic event. `aziron skill install scalability-performance-review` already ran the `git` (block) and `k6` (warn) prechecks below before this skill was deployed.

## When to Use

- A launch, marketing push, or seasonal event (e.g. a Black Friday sale) is expected to multiply current traffic and no load test has been run yet.
- A service has never been load tested and its actual capacity ceiling is unknown.
- Capacity planning needs a number ("we can handle N req/s at p99 < Xms"), not a guess.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (load-test scripts and results are versioned with the code)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "k6",
      "label": "k6 installed (or Locust as an alternative load-testing tool)",
      "check": {"kind": "binary", "value": "k6"},
      "severity": "warn",
      "install": "https://grafana.com/docs/k6/latest/set-up/install-k6/",
      "docs": "https://grafana.com/docs/k6/latest/"
    }
  ]
}
```

If the `k6` warning fired during install, either install k6 or use Locust (or another load tool the team already standardizes on) in its place — the workflow below is written for k6 but the same load-profile and bottleneck-correlation approach applies either way.

## Workflow

1. Pull a realistic load profile from production: request-rate over time (including the real peak/spike shape, not just the average RPS), the actual endpoint mix weighted by real traffic share, and typical payload sizes — sourced from existing APM/metrics dashboards, not assumptions.
2. Translate that profile into a k6 script (`scripts/load-test.js`) with stages that mirror the real ramp shape (ramp-up, sustained peak, ramp-down) and per-endpoint weighting matching production. If using Locust instead, encode the same profile as a `locustfile.py` with weighted tasks.
3. Run it against staging — never production, unless this is an explicitly sanctioned game-day: `k6 run --vus 50 --duration 5m scripts/load-test.js`, scaling `--vus`/duration to the target multiple of current peak traffic.
4. Watch both the tool's own output (p95/p99 latency, error rate, iteration rate) and the system's own metrics (CPU, memory, DB connection pool, queue depth) during the run — the bottleneck is whichever resource saturates first, not whichever one you expected.
5. Identify the actual bottleneck by correlating the moment latency/errors start climbing with which system metric crossed a ceiling at the same timestamp — don't guess from an architecture diagram alone.
6. Commit the load-test script and a summary of results, and write up capacity headroom as a concrete number: "current staging config sustains N req/s before `<bottleneck component>` saturates; production has M req/s of headroom at expected peak" — plus the specific scaling action needed to raise that ceiling.

## Common Mistakes

- Load-testing with a flat, evenly-distributed request rate instead of the real spiky/peaked shape — flat load tests hide the failure mode that only shows up under a sudden burst.
- Testing only the "average" endpoint mix instead of weighting by actual traffic share.
- Declaring a bottleneck based on guesswork without correlating the latency spike to a saturated system metric at the same timestamp.
- Running the test against production without explicit sign-off, or against a staging config that doesn't match production and treating the result as representative.
