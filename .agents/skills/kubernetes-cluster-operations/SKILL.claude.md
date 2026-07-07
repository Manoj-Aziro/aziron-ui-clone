---
name: kubernetes-cluster-operations
description: Use when a workload needs to be deployed, scaled, or rolled back on a Kubernetes cluster
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# Kubernetes Cluster Operations (Claude Code)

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

Use the Bash tool for every step below; use Read/Edit only for the manifest/chart YAML itself, never for live cluster state.

1. Always start with `kubectl config current-context` and print it back to the user before running anything else — never assume which cluster is active.
2. If the context looks wrong or ambiguous (e.g. a name containing `prod` when the user didn't mention production), **stop and ask** which cluster they actually mean before proceeding.
3. Apply manifests with an explicit namespace: `kubectl apply -f <file-or-dir> -n <namespace>`, or for chart-based releases `helm upgrade --install <release> <chart> -n <namespace> -f values.yaml`.
4. Watch the rollout: `kubectl rollout status deployment/<name> -n <namespace>`. If it fails, report the status and ask before running `kubectl rollout undo` — don't roll back automatically without telling the user what's being reverted.
5. Before scaling, check for an HPA: `kubectl get hpa -n <namespace>` — if one manages the target deployment, tell the user rather than silently overriding it with `kubectl scale`.

## Common Mistakes

- Running `kubectl apply`/`delete`/`scale` without first printing and confirming the current context — this is the single most common way to hit the wrong cluster.
- Treating a context name containing `prod`/`production` as routine — always double-check with the user before applying changes there.
- Auto-rolling-back a failed deployment without telling the user which revision it's reverting to.
- Scaling a deployment that an HPA already manages instead of adjusting the HPA's min/max.
