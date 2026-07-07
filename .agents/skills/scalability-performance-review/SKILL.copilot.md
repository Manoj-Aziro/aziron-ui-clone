---
name: scalability-performance-review
description: Use when a system needs a load/scalability review before a major traffic event
category: architecture
kit: architect
role: Architect
provider: copilot
---

# Scalability & Performance Review (GitHub Copilot)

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

## Workflow

Author the k6 script in the VS Code editor; run `k6 run` and any git commands through the integrated terminal, confirming the target environment with the user before executing.

1. Ask the user for the production traffic profile — request-rate over time including the real peak/spike shape, endpoint mix by actual traffic share, and typical payload sizes — or open any exported dashboard files already in the workspace. Never invent these numbers.
2. Create `scripts/load-test.js` in the editor with stages mirroring the real ramp shape (ramp-up, sustained peak, ramp-down) and per-endpoint weighting matching production.
3. Confirm the target is staging (never production without explicit sign-off) and run `k6 run --vus 50 --duration 5m scripts/load-test.js` in the terminal.
4. Capture k6's own output in the terminal and ask the user for the corresponding system metrics (CPU, memory, DB pool, queue depth) over the same time window.
5. Correlate the timestamp where latency/errors start climbing with whichever system metric crossed a ceiling at that same moment — report the specific bottleneck, not a guess.
6. Commit the script via the terminal, and report capacity headroom as a concrete number plus the specific scaling action needed — don't just report pass/fail.

## Common Mistakes

- Load-testing with a flat, evenly-distributed request rate instead of the real spiky/peaked shape.
- Inventing a plausible-sounding traffic profile instead of asking the user for real production numbers.
- Declaring a bottleneck based on guesswork without correlating the latency spike to a saturated system metric at the same timestamp.
- Running the test against production, or executing it at all, without the user's explicit confirmation of the target environment.
