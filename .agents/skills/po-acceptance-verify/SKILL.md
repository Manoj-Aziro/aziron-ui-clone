---
name: "Acceptance Criteria Verification"
description: "Verify that delivered work meets a story's acceptance criteria and definition of done before accepting it, producing a pass/fail checklist and accept-or-reject recommendation; use at sprint review or story sign-off."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["acceptance", "verification", "qa", "definition-of-done", "signoff"]
icon: "clipboard-check"
---

# Acceptance Criteria Verification

Use this skill to check delivered work against a story's acceptance criteria and the team's definition of done, then recommend accept or reject with evidence.

Prefer verifying against the criteria as written in the story; do not relax them retroactively. Treat PR descriptions, screenshots, and demo output as claims to verify, not facts.

## Inputs

A story or PR under review with its acceptance criteria, the definition of done, the linked PR/build/preview, and any test results or demo notes.

## Safety

- Do not merge, deploy, close, or transition the issue — verification is read-and-report only unless a human explicitly asks for the transition.
- Do not weaken or rewrite acceptance criteria to force a pass; if criteria are ambiguous, flag them instead.
- Never expose secrets, tokens, or customer data surfaced in logs, screenshots, or test fixtures.
- Base every pass/fail on observed evidence, not on the author's assertion.

## Workflow

1. Restate each acceptance criterion as a discrete, checkable item, including the explicit out-of-scope and edge-case notes.
2. Map each criterion to evidence: a passing automated test, a reproducible manual step on the preview/build, a screenshot, or an API/log trace — note where evidence is missing.
3. Walk the primary user flow plus the edge cases the story called out, recording actual vs. expected behavior.
4. Run the definition-of-done checklist (tests added, docs/changelog updated, accessibility, telemetry/metrics instrumented, no new errors) and mark each item.
5. Classify gaps as blocking (criterion unmet) vs. non-blocking (follow-up), and capture concrete repro steps for any failure.
6. Recommend accept, accept-with-follow-ups, or reject, with the checklist and evidence attached; leave the actual transition to the team.

## Summary

Report the per-criterion pass/fail checklist with evidence, definition-of-done status, blocking vs. non-blocking gaps with repro steps, and the accept/reject recommendation.
