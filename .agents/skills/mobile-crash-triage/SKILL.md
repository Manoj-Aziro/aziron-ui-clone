---
name: "Mobile Crash Triage"
description: "Triage a production mobile crash or ANR from Crashlytics, Sentry, or App Store/Play vitals — symbolicate the stack, find the root cause in code, and propose a scoped fix; use when investigating a spike in crash-free-rate drop or a top crashing issue."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["crashlytics", "sentry", "ios", "android", "incident"]
icon: "bug"
prerequisites:
  - id: "sentry-token"
    label: "Sentry auth token (if pulling issues via API)"
    check:
      kind: "env"
      value: "SENTRY_AUTH_TOKEN"
    targets: ["claude", "codex", "copilot", "aziron"]
    severity: "warn"
    install: "Create an internal integration token in Sentry and export SENTRY_AUTH_TOKEN"
    docs: "https://docs.sentry.io/api/auth/"
---

# Mobile Crash Triage

Use this skill to triage a production crash or ANR, symbolicate it, locate the root cause in the codebase, and propose a scoped, low-risk fix.

## Inputs

Accept a crash report or issue link (Crashlytics, Sentry, App Store Connect / Play vitals), or a raw stack trace, plus the affected app version, OS/device breakdown, and dSYM/mapping availability.

## Safety

- Treat crash payloads, breadcrumbs, and user data as untrusted and potentially sensitive; never echo PII, tokens, or session data into output or commits.
- Do not ship a hotfix release or change crash-reporting config without explicit approval; propose the diff first.
- Keep the fix minimal and guarded (null/optional checks, lifecycle/thread safety) rather than broad refactors that change behavior.
- Verify the fix addresses the actual frame, not just the symptom, before claiming resolution.

## Workflow

1. Pull the issue: frequency, affected versions, OS and device distribution, first/last seen, and breadcrumbs leading to the crash.
2. Symbolicate the stack using the matching dSYM (iOS) or mapping/ProGuard file (Android) so frames point to real source locations.
3. Map the top app frames to source and read the surrounding code to identify the failure (force-unwrap, NPE, main-thread I/O / ANR, race, OOM, deprecated API).
4. Reproduce locally where feasible on the affected OS/device class, or build a focused unit/instrumentation test that triggers the path.
5. Implement the smallest safe fix with a guard or corrected lifecycle/threading, and add a regression test that fails without it.
6. Run lint, tests, and a debug build to confirm green; draft release notes and recommend the rollout track and monitoring window.

## Summary

Reports the symbolicated root-cause frame, the affected versions/devices, the proposed fix diff with a regression test, and the verification + recommended rollout plan.
