---
name: mlops-deployment-pipeline
description: Use when a trained model needs to be packaged and deployed to a serving endpoint (e.g. BentoML or SageMaker)
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: codex
---

# MLOps Deployment Pipeline (Codex CLI)

## Overview

Packages a trained model into a containerized serving artifact, deploys it to an endpoint, and smoke-tests the endpoint before considering the deployment done — turning a model file sitting on disk into something that actually answers requests.

## When to Use

- A model has cleared evaluation and needs to move from a notebook/training script into something that serves predictions over an API.
- An existing serving endpoint needs a new model version deployed without breaking the running one.
- Standing up the first serving pipeline for a model that has never been deployed before.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "python3",
      "label": "Python 3 installed",
      "check": {"kind": "binary", "value": "python3"},
      "severity": "block",
      "docs": "https://www.python.org/downloads/"
    },
    {
      "id": "aws-cli",
      "label": "AWS CLI available (needed only if deploying to SageMaker)",
      "check": {"kind": "binary", "value": "aws"},
      "severity": "warn",
      "install": "https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html",
      "docs": "https://docs.aws.amazon.com/sagemaker/latest/dg/whatis.html"
    }
  ]
}
```

## Workflow

Run build/containerize/smoke-test commands through Codex's sandboxed shell exec tool; use `apply_patch` for `service.py`/`bentofile.yaml`. Pushing images or creating/updating a live endpoint touches real external infrastructure — treat those steps as requiring explicit user confirmation and, where credentials or network access the sandbox lacks are required, execution outside the sandbox.

1. Verify: `python3 --version`; install BentoML via exec: `pip install bentoml`.
2. Author `service.py` and `bentofile.yaml` via `apply_patch`, checking whether the repo already has one before scaffolding fresh.
3. Build via exec: `bentoml build`, then `bentoml containerize <bento_tag>`.
4. Confirm the exact deploy target with the user (registry, cluster/namespace, ECS service, or SageMaker endpoint) before attempting a push or deploy; if the sandbox lacks registry/cloud credentials or network egress, tell the user the exact command to run themselves outside the sandbox.
5. Smoke-test the resulting endpoint via exec: `curl -X POST <endpoint_url>/predict -H "Content-Type: application/json" -d '{...}'`, checking the actual response body/prediction, not just the status code.
6. Never write, echo, or capture cloud credentials, registry tokens, or execution-role secrets in output you return or files written by `apply_patch`.
7. Recommend a canary/staged rollout over a full traffic cutover for a first or risky deploy.

## Common Mistakes

- Attempting a registry push or live endpoint change inside the sandbox when it lacks the credentials/network access to do so, instead of escalating to the user.
- Treating a successful build/containerize as done instead of smoke-testing the endpoint's actual response.
- Letting secrets end up in `bentofile.yaml`, `service.py`, or captured command output.
- Recommending a full traffic cutover instead of a canary/staged rollout.
