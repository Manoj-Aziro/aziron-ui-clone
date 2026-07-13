---
name: "Mobile CI Pipeline Setup"
description: "Set up or harden a mobile CI/CD pipeline (GitHub Actions, Bitrise, or Fastlane lanes) covering caching, signing, build, unit/UI tests, and artifact distribution to TestFlight/internal tracks; use when builds are flaky, slow, or releases are manual."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "devops"
tags: ["ci", "github-actions", "fastlane", "bitrise", "mobile"]
icon: "git-branch"
prerequisites:
  - id: "gh-cli"
    label: "GitHub CLI for workflow and secret management"
    check:
      kind: "binary"
      value: "gh"
      version: ">=2.0"
    targets: ["claude", "codex", "copilot", "aziron"]
    severity: "warn"
    install: "brew install gh, then run gh auth login"
    docs: "https://cli.github.com"
  - id: "ci-config-dir"
    label: "CI workflow directory present"
    check:
      kind: "file"
      value: ".github/workflows"
    severity: "warn"
    install: "Create .github/workflows (GitHub Actions) or bitrise.yml at the repo root"
---

# Mobile CI Pipeline Setup

Use this skill to create or harden a mobile CI/CD pipeline that builds, tests, signs, and distributes iOS and Android artifacts reliably and fast.

## Inputs

Accept the CI provider (GitHub Actions, Bitrise, CircleCI), the platforms to cover, the desired triggers (PR checks, nightly, tag-based release), and the distribution target (TestFlight, Play internal, Firebase App Distribution).

## Safety

- Reference signing certs, keystores, and API keys only via CI secrets; never hardcode or print them, and confirm secret names with a human before wiring.
- Do not enable auto-deploy to production tracks; gate store uploads behind manual approval or a protected tag.
- Make pipeline changes incrementally and keep existing passing jobs green; do not delete checks other teams depend on.
- Treat third-party actions/steps as supply-chain surface; pin them to a SHA or trusted version.

## Workflow

1. Inspect existing CI config, the build commands the project uses, and current pain points (cold caches, missing matrix, manual signing, flaky simulators).
2. Define jobs: lint + type-check, unit tests, then platform builds — iOS on macOS runners with fastlane match/keychain signing, Android with Gradle and a CI keystore from secrets.
3. Add dependency and build caching (Gradle, CocoaPods, npm/yarn, Hermes) keyed on lockfiles to cut runtime, and pin runner images and action versions.
4. Wire UI/instrumentation tests on simulator/emulator where present, with retry-on-flake bounded and artifacts (logs, screenshots) uploaded on failure.
5. Add a release lane triggered by tags that builds signed artifacts and uploads to the chosen non-production track via fastlane pilot/supply, behind manual approval.
6. Run a dry-run of the workflow (`gh workflow run` or a draft PR), confirm jobs pass, and document required secrets and how to rotate them.

## Summary

Reports the jobs and triggers configured, caching and signing approach, the secrets required, the distribution lane added, and the dry-run result.
