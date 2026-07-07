---
name: kubernetes-cluster-operations
description: Use when a workload needs to be deployed, scaled, or rolled back on a Kubernetes cluster
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# Kubernetes Cluster Operations (Codex CLI)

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

Run commands through Codex's shell exec tool. Cluster connectivity depends on network access to the API server — if the sandbox's network policy blocks it, `kubectl cluster-info` will time out; escalate for approval rather than assuming the cluster is down.

1. Run `kubectl config current-context` first and report it before running anything else — never assume which cluster is active.
2. If the context name suggests production, or is ambiguous, tell the user and get confirmation before continuing.
3. Apply manifests with an explicit namespace: `kubectl apply -f <file-or-dir> -n <namespace>`, or for chart-based releases `helm upgrade --install <release> <chart> -n <namespace> -f values.yaml` — treat these as consequential, irreversible actions requiring approval, like any other write against live infrastructure.
4. Watch the rollout: `kubectl rollout status deployment/<name> -n <namespace>`. If it fails, report the status and request approval before running `kubectl rollout undo`.
5. Before scaling, check `kubectl get hpa -n <namespace>` — if an HPA manages the target, tell the user instead of overriding it with `kubectl scale`.

## Common Mistakes

- Treating mutating `kubectl`/`helm` commands as routine reads that don't need approval — they change live cluster state.
- Assuming a `kubectl cluster-info` timeout means the cluster is down, when it may be the sandbox's network policy blocking the request.
- Rolling back a failed deployment without reporting which revision it's reverting to.
- Scaling a deployment that's already managed by an HPA instead of adjusting the HPA.
