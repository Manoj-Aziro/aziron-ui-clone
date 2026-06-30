---
name: "Mobile Startup and Runtime Profiling"
description: "Profile mobile app startup time, jank/frame drops, memory, and bundle/app size, then deliver targeted optimizations with before/after measurements; use when the app feels slow to launch, scroll, or is bloated in size."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "mobile"
tags: ["performance", "profiling", "react-native", "ios", "android"]
icon: "gauge"
prerequisites:
  - id: "adb"
    label: "Android Debug Bridge for on-device tracing"
    check:
      kind: "binary"
      value: "adb"
      version: ">=1.0.41"
    targets: ["claude", "codex", "copilot", "aziron"]
    severity: "warn"
    install: "Install Android platform-tools and add adb to PATH"
    docs: "https://developer.android.com/tools/adb"
---

# Mobile Startup and Runtime Profiling

Use this skill to measure and improve mobile startup time, frame jank, memory pressure, and app/bundle size with reproducible before/after numbers.

## Inputs

Accept the symptom (cold-start latency, scroll jank, memory growth, large download size), the target platform and device class, and any user-reported screens or flows.

## Safety

- Measure before changing — capture a baseline so every optimization is justified by data, not assumption.
- Do not strip features, disable telemetry, or remove logging that other teams rely on; flag tradeoffs explicitly.
- Keep changes scoped and reversible; avoid swapping core libraries or build modes without approval.
- Profile on release-like builds, not debug, so numbers reflect production behavior.

## Workflow

1. Reproduce and baseline: capture cold/warm start (Android `adb shell am start -W`, iOS Instruments App Launch / `os_signpost`), frame timing (Systrace/Perfetto, Xcode Instruments), and current app/bundle size.
2. Identify hot spots: main-thread work at launch, synchronous I/O, oversized images, unbatched renders, retained allocations, or large dependencies in the bundle.
3. Apply targeted fixes — defer/lazy-init non-critical work, move work off the main thread, memoize and virtualize lists, compress/resize assets, enable Hermes/R8/dead-code stripping, and code-split where supported.
4. Re-measure each change against the baseline on the same device and build configuration; keep only changes that show a real, stable improvement.
5. Add a lightweight performance guard where possible (startup marker assertion, bundle-size budget check) to prevent regressions.
6. Run the build and test suite to confirm no functional regressions from the optimizations.

## Summary

Reports the baseline vs. after metrics (startup ms, frame drops, memory, size), the specific optimizations applied per metric, and any regression guard added.
