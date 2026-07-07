---
name: kubernetes-cluster-operations
description: Use when a workload needs to be deployed, scaled, or rolled back on a Kubernetes cluster
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# Kubernetes Cluster Operations

## Overview

Confirms the target cluster/context, then deploys, scales, or rolls back workloads using `kubectl` (raw manifests) or `helm` (chart-based releases), watching rollouts to a known-good or known-reverted state.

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
      "check": {"kind": "binary", "value": "kubectl"},
      "severity": "block",
      "install": "https://kubernetes.io/docs/tasks/tools/#kubectl",
      "docs": "https://kubernetes.io/docs/reference/kubectl/",
      "setup": [
        {"id": "install-kubectl", "label": "Install kubectl (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "kubectl"]}
      ]
    },
    {
      "id": "helm-cli",
      "label": "Helm installed",
      "check": {"kind": "binary", "value": "helm"},
      "severity": "warn",
      "install": "https://helm.sh/docs/intro/install/",
      "docs": "https://helm.sh/docs/",
      "setup": [
        {"id": "install-helm", "label": "Install Helm (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "helm"]}
      ]
    },
    {
      "id": "cluster-connectivity",
      "label": "kubectl resolves a reachable cluster",
      "check": {"kind": "command", "argv": ["kubectl", "cluster-info"]},
      "severity": "warn",
      "docs": "https://kubernetes.io/docs/tasks/access-application-cluster/configure-access-multiple-clusters/",
      "setup": [
        {"id": "list-contexts", "label": "List available kubeconfig contexts", "kind": "command", "argv": ["kubectl", "config", "get-contexts"]}
      ]
    }
  ]
}
```

`kubectl-cli` blocks install; `helm-cli` only warns since not every cluster operation needs Helm; `cluster-connectivity` only warns since selecting the right kubeconfig context is commonly finished interactively after install.

## Workflow

1. Confirm which cluster you're targeting before doing anything: `kubectl config current-context`; list all available with `kubectl config get-contexts` and switch with `kubectl config use-context <name>`.
2. Apply manifests directly: `kubectl apply -f <file-or-dir>` — always pass `-n <namespace>` explicitly rather than relying on the context's default namespace.
3. Watch a rollout to completion: `kubectl rollout status deployment/<name> -n <namespace>`.
4. Roll back a bad deploy: `kubectl rollout undo deployment/<name> -n <namespace>` (add `--to-revision=<n>` to target a specific prior revision; `kubectl rollout history deployment/<name>` lists them).
5. Scale a workload: `kubectl scale deployment/<name> --replicas=<n> -n <namespace>` — check `kubectl get hpa -n <namespace>` first so you don't fight an autoscaler that will just revert it.
6. For chart-based deploys, use Helm instead of raw manifests: `helm upgrade --install <release> <chart> -n <namespace> -f values.yaml`.

## Common Mistakes

- Running `kubectl apply`/`delete`/`scale` against the wrong context — always confirm `kubectl config current-context` first; a stale context silently targets the wrong cluster, possibly production.
- Manually scaling a deployment that's already managed by a HorizontalPodAutoscaler — it reverts the change moments later.
- Forgetting `-n <namespace>` and having a command silently target `default` instead of the intended namespace.
- Mixing `kubectl apply -f` and `helm upgrade` for the same release — Helm's ownership metadata drifts out of sync with manually applied resources, and the next `helm upgrade` can revert or fight the manual changes.
