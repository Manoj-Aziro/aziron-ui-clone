---
name: kubernetes-cluster-operations
description: Use when a workload needs to be deployed, scaled, or rolled back on a Kubernetes cluster
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# Kubernetes Cluster Operations (Aziron)

## Overview

Confirms the target cluster/context, then deploys, scales, or rolls back workloads using `kubectl` (raw manifests) or `helm` (chart-based releases), watching rollouts to a known-good or known-reverted state. `aziron skill install kubernetes-cluster-operations` already ran the `binary:kubectl`/`binary:helm`/`cluster-info` prechecks below before this skill was deployed — this document is what to do next.

## When to Use

- A new or updated manifest/chart needs to be deployed to a cluster.
- A deployment needs to be scaled up/down or rolled back after a bad release.
- Someone needs to confirm which cluster/namespace a command actually targeted.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "kubectl-cli",
      "label": "kubectl installed",
      "check": { "kind": "binary", "value": "kubectl" },
      "severity": "block",
      "install": "https://kubernetes.io/docs/tasks/tools/#kubectl",
      "docs": "https://kubernetes.io/docs/reference/kubectl/",
      "setup": [
        {
          "id": "install-kubectl",
          "label": "Install kubectl (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "kubectl"]
        }
      ]
    },
    {
      "id": "helm-cli",
      "label": "Helm installed",
      "check": { "kind": "binary", "value": "helm" },
      "severity": "warn",
      "install": "https://helm.sh/docs/intro/install/",
      "docs": "https://helm.sh/docs/",
      "setup": [
        {
          "id": "install-helm",
          "label": "Install Helm (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "helm"]
        }
      ]
    },
    {
      "id": "cluster-connectivity",
      "label": "kubectl resolves a reachable cluster",
      "check": {
        "kind": "command",
        "argv": ["kubectl", "cluster-info"]
      },
      "severity": "warn",
      "docs": "https://kubernetes.io/docs/tasks/access-application-cluster/configure-access-multiple-clusters/",
      "setup": [
        {
          "id": "list-contexts",
          "label": "List available kubeconfig contexts",
          "kind": "command",
          "argv": ["kubectl", "config", "get-contexts"]
        }
      ]
    }
  ]
}
```

`kubectl-cli` blocks install; `helm-cli` and `cluster-connectivity` only warn — Helm isn't always needed, and picking the right kubeconfig context is commonly finished interactively after install.

## Workflow

1. If the connectivity warning fired during install, run `kubectl config get-contexts`, pick the right one with `kubectl config use-context <name>`, then re-run `kubectl cluster-info` to confirm.
2. Confirm the target once more before any change: `kubectl config current-context`.
3. Apply manifests (`kubectl apply -f <file-or-dir> -n <namespace>`) or, for chart-based releases, `helm upgrade --install <release> <chart> -n <namespace> -f values.yaml`.
4. Watch the rollout: `kubectl rollout status deployment/<name> -n <namespace>`; roll back with `kubectl rollout undo deployment/<name> -n <namespace>` if it's bad.
5. For CI runners installing this skill non-interactively, provision the kubeconfig context via the runner's secret store (a scoped service-account token) rather than an interactive `kubectl config use-context`.

## Common Mistakes

- Treating the `warn`-severity connectivity check as "done" — a warning means `kubectl`/`helm` are installed, not that they're pointed at the right cluster yet.
- Running changes against the wrong context — always confirm `kubectl config current-context` immediately before `apply`/`scale`/`rollout undo`.
- Manually scaling a deployment already managed by a HorizontalPodAutoscaler — it reverts the change moments later.
- Mixing `kubectl apply -f` and `helm upgrade` for the same release — Helm's ownership metadata drifts out of sync with manual changes.
