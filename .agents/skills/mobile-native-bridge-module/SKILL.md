---
name: "Mobile Native Bridge Module"
description: "Implement or debug a native platform bridge (React Native TurboModule/Native Module, Flutter platform channel, or Capacitor plugin) exposing iOS/Android APIs to the JS/Dart layer; use when a feature needs native capabilities not covered by existing packages."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "mobile"
tags: ["react-native", "flutter", "ios", "android", "native"]
icon: "plug"
prerequisites:
  - id: "xcode-tools"
    label: "Xcode command line tools (iOS native build)"
    check:
      kind: "binary"
      value: "xcodebuild"
      version: ">=15.0"
    targets: ["claude", "codex", "copilot", "aziron"]
    severity: "warn"
    install: "Install Xcode from the App Store, then run xcode-select --install"
    docs: "https://developer.apple.com/xcode/"
  - id: "java-runtime"
    label: "JDK for Android native build (Gradle)"
    check:
      kind: "binary"
      value: "java"
      version: ">=17"
    targets: ["claude", "codex", "copilot", "aziron"]
    severity: "warn"
    install: "Install a JDK 17 (e.g. Temurin) and set JAVA_HOME"
    docs: "https://adoptium.net"
---

# Mobile Native Bridge Module

Use this skill to implement or debug a native bridge that exposes platform APIs (camera, biometrics, BLE, secure storage, etc.) to the JS or Dart layer.

## Inputs

Accept the capability to expose, the target framework (React Native old/new architecture, Flutter, Capacitor), the method signatures wanted on the JS/Dart side, and whether iOS, Android, or both are in scope.

## Safety

- Marshal types explicitly across the bridge; never pass platform objects that cannot serialize, and validate all arguments coming from JS/Dart as untrusted.
- Do not request new device permissions or entitlements without flagging the Info.plist / AndroidManifest changes for human approval.
- Keep secrets and keychain/keystore access on the native side; never log credential material crossing the bridge.
- Avoid blocking the main/UI thread; dispatch heavy work to background queues and resolve promises/futures back on the correct thread.

## Workflow

1. Detect the architecture: RN new (TurboModule + codegen spec) vs old (NativeModule), Flutter MethodChannel/EventChannel, or Capacitor plugin scaffolding.
2. Define the cross-language interface — RN TS spec / Flutter Dart channel API / Capacitor plugin definition — as the single source of truth for method names and types.
3. Implement the iOS side (Swift/Obj-C) and Android side (Kotlin/Java), handling threading, permission checks, and error propagation back as rejections/exceptions.
4. Register the module/plugin (package list, podspec/Podfile, Gradle module) and run pod install / Gradle sync as needed.
5. Add a thin JS/Dart wrapper with typed signatures and a usage example, plus a unit test for the wrapper and a manual native test note.
6. Build both platforms (`xcodebuild`/`gradlew assembleDebug` or `flutter build`) and exercise the method on simulator/emulator to confirm round-trip and error paths.

## Summary

Reports the interface contract, native files added per platform, permission/entitlement changes flagged, and the build + round-trip verification result.
