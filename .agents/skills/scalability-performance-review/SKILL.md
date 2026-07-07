---
name: scalability-performance-review
description: Use when a system needs a load/scalability review before a major traffic event
category: architecture
kit: architect
role: Architect
---

# Scalability & Performance Review

## Overview

Builds a realistic load profile from production traffic patterns, runs it against staging with k6, and identifies the actual bottleneck — not a guessed one — before a launch, sale, or other major traffic event.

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

`git` blocks — the load-test script and its results need to live in the repo alongside the code they test. `k6` only warns: Locust or another load tool is an acceptable substitute if k6 isn't the team's standard.

## Workflow

1. Pull a realistic load profile from production: request-rate over time (including the real peak/spike shape, not just the average RPS), the actual endpoint mix weighted by real traffic share, and typical payload sizes — sourced from existing APM/metrics dashboards, not assumptions.
2. Translate that profile into a k6 script (`scripts/load-test.js`) with stages that mirror the real ramp shape (ramp-up, sustained peak, ramp-down) and per-endpoint weighting matching production.
3. Run it against staging — never production, unless this is an explicitly sanctioned game-day: `k6 run --vus 50 --duration 5m scripts/load-test.js`, scaling `--vus`/duration to the target multiple of current peak traffic.
4. Watch both k6's own output (p95/p99 latency, error rate, iteration rate) and the system's own metrics (CPU, memory, DB connection pool, queue depth) during the run — the bottleneck is whichever resource saturates first, not whichever one you expected.
5. Identify the actual bottleneck by correlating the moment latency/errors start climbing in k6's output with which system metric crossed a ceiling at the same timestamp — don't guess from an architecture diagram alone.
6. Write up capacity headroom as a concrete number: "current staging config sustains N req/s before `<bottleneck component>` saturates; production has M req/s of headroom at expected peak" — plus the specific scaling action (add a read replica, raise pool size, add worker nodes) needed to raise that ceiling.

## Common Mistakes

- Load-testing with a flat, evenly-distributed request rate instead of the real spiky/peaked shape — flat load tests hide the failure mode that only shows up under a sudden burst.
- Testing only the "average" endpoint mix instead of weighting by actual traffic share — a rarely-hit but expensive endpoint can dominate under real peak load in ways a uniform test misses.
- Declaring a bottleneck based on guesswork ("it's probably the database") without correlating k6's latency spike to a saturated system metric at the same timestamp.
- Running the test against production without explicit sign-off, or against a staging config that doesn't match production (smaller instance sizes, no connection-pool limits) and treating the result as representative.
- Reporting a pass/fail instead of a headroom number — "it handled the test" isn't actionable; "N req/s of headroom before X saturates" is.
