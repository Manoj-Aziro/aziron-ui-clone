---
name: "Launch Readiness & GTM"
description: "Run a go-to-market launch readiness review — cross-functional checklist, risk assessment, comms plan, and go/no-go recommendation — to use before shipping a feature or product to customers."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "release"
tags: ["launch", "gtm", "go-no-go", "release", "readiness"]
icon: "rocket"
---

# Launch Readiness & GTM
Use this skill to verify a feature is truly ready to ship and to assemble the cross-functional go-to-market plan and go/no-go call.

## Inputs
- The feature/release scope, target launch date, audience (GA, beta, % rollout), and the PRD or spec.
- Optional: current QA/test status, support enablement state, marketing assets, legal/compliance constraints, and rollback plan.

## Safety
- Do not declare "ready" on unverified claims; mark each checklist item as confirmed, pending, or blocked with its owner.
- Never recommend Go while a release-blocking risk (data loss, security, compliance, no rollback) is open.
- Keep customer comms drafts factual — no unconfirmed dates, SLAs, or capabilities.

## Workflow
1. Assemble the cross-functional checklist across Product, Eng/QA, Design, Docs, Support, Marketing, Sales, Legal, and Data/analytics.
2. Verify each track's status with its owner; classify items confirmed / pending / blocked and capture evidence links.
3. Confirm the technical safety net exists: feature flag or staged rollout, monitoring/alerts, and a tested rollback path.
4. Verify success metrics and dashboards are instrumented and baselined so launch impact is measurable day one.
5. Run a risk assessment (likelihood x impact) and define the mitigation or contingency for each material risk.
6. Draft the comms plan: internal announcement, customer/release notes, support enablement, and the rollout sequence.
7. Render a Go / No-Go / Conditional-Go recommendation with the explicit conditions and owners gating launch.

## Summary
Reports a launch-readiness scorecard by track, a risk register with mitigations, a tiered comms/rollout plan, and a clear go/no-go recommendation with gating conditions and owners.
