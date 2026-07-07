---
name: mlops-deployment-pipeline
description: Use when a trained model needs to be packaged and deployed to a serving endpoint (e.g. BentoML or SageMaker)
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: copilot
---

# MLOps Deployment Pipeline (GitHub Copilot)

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

Run build/containerize/deploy/smoke-test commands through the VS Code integrated terminal, confirming each with the user before execution; use the editor for `service.py`/`bentofile.yaml`.

1. Verify in the terminal: `python3 --version`; install BentoML: `pip install bentoml`.
2. Author `service.py` (BentoML service wrapping `.predict()` behind an API) and `bentofile.yaml`, checking whether the repo already has one before scaffolding fresh.
3. Build in the terminal: `bentoml build`, then `bentoml containerize <bento_tag>`.
4. Confirm the exact deploy target with the user (registry, cluster/namespace, ECS service, or SageMaker endpoint name) before pushing the image or triggering a real deploy — this changes live infrastructure.
5. Smoke-test the endpoint in the terminal: `curl -X POST <endpoint_url>/predict -H "Content-Type: application/json" -d '{...}'`, checking the actual response body/prediction, not just the status code.
6. Never place cloud credentials, registry tokens, or execution-role secrets in `bentofile.yaml`, `service.py`, or chat output.
7. Recommend a canary/staged rollout over a full traffic cutover for a first or risky deploy.

## Common Mistakes

- Pushing an image or modifying a live endpoint without confirming the exact target with the user.
- Treating a successful build/containerize as done instead of smoke-testing the endpoint's actual response.
- Placing secrets in `bentofile.yaml`/`service.py` instead of the deploy-time environment.
- Recommending a full traffic cutover instead of a canary/staged rollout.
