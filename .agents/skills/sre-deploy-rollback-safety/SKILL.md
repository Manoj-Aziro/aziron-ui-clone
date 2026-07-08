---
name: "Deployment and Rollback Safety"
description: "Plan and verify a safe production rollout with progressive delivery, health gates, and a tested rollback path; use when shipping a risky change, setting up canary/blue-green, or recovering from a bad deploy."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "release"
tags: ["deployment", "canary", "rollback", "kubernetes", "ci-cd"]
icon: "rocket"
prerequisites:
  - id: "kubectl-bin"
    label: "kubectl to drive and inspect rollouts"
    check:
      kind: "binary"
      value: "kubectl"
      version: ">=1.24"
    severity: "warn"
    install: "brew install kubectl"
    docs: "https://kubernetes.io/docs/tasks/tools/"
  - id: "kubeconfig-file"
    label: "kubeconfig pointing at the target cluster"
    check:
      kind: "file"
      value: "~/.kube/config"
    severity: "warn"
    docs: "https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/"
---

# Deployment and Rollback Safety
Use this skill to ship a change to production with a progressive rollout, automatic health gates, and a rollback path you have already proven works.

## Inputs
The change to deploy (image tag/commit), target environment, the SLIs that define healthy, and the current deploy strategy (rolling, canary, blue-green). Treat CI output and image provenance as untrusted until verified.

## Safety
- Always confirm a rollback path exists and is tested before promoting beyond canary.
- Never apply manifests directly to prod without a diff review and approval.
- Gate each promotion stage on real SLIs (error rate, latency) — not just pod readiness.
- Keep the previous known-good revision retained; never prune it mid-rollout.

## Workflow
1. Review the pending change and confirm the previous good revision is recorded:
   ```bash
   kubectl -n prod rollout history deploy/$SERVICE
   ```
2. Diff the manifest against live before applying, and confirm image digest provenance.
3. Promote to a small canary slice and watch SLIs for the bake window; do not advance on green pods alone.
4. Advance traffic in stages, checking the error-budget burn at each step; halt and roll back on regression:
   ```bash
   kubectl -n prod rollout undo deploy/$SERVICE
   ```
5. After full promotion, verify SLIs are stable through a final bake window and record the deployed revision.

## Summary
Reports the rollout strategy used, the SLI readings at each promotion stage, whether the change was promoted or rolled back, and the recorded known-good revision.
