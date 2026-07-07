---
name: kubernetes-cluster-operations
description: Use when a workload needs to be deployed, scaled, or rolled back on a Kubernetes cluster
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# Kubernetes Cluster Operations (GitHub Copilot)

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

## Workflow

Run commands through the VS Code integrated terminal ("Run in Terminal"), confirming the target cluster with the user before any mutating command.

1. Run `kubectl config current-context` first and show it to the user — never assume which cluster is active.
2. If the context name suggests production, or is ambiguous, ask the user to confirm before continuing.
3. Apply manifests with an explicit namespace: `kubectl apply -f <file-or-dir> -n <namespace>`, or for chart-based releases `helm upgrade --install <release> <chart> -n <namespace> -f values.yaml`.
4. Watch the rollout: `kubectl rollout status deployment/<name> -n <namespace>`. If it fails, report the status and ask before running `kubectl rollout undo`.
5. Before scaling, check `kubectl get hpa -n <namespace>` — if an HPA manages the target, tell the user instead of overriding it with `kubectl scale`.

## Common Mistakes

- Running mutating `kubectl`/`helm` commands without first showing the user the current context.
- Treating a `prod`-looking context as routine — always confirm before applying there.
- Rolling back a failed deployment without telling the user which revision it's reverting to.
- Scaling a deployment that's already managed by an HPA instead of adjusting the HPA.
