---
name: mlops-deployment-pipeline
description: Use when a trained model needs to be packaged and deployed to a serving endpoint (e.g. BentoML or SageMaker)
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: claude
---

# MLOps Deployment Pipeline (Claude Code)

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

Use the Bash tool for build/containerize/deploy/smoke-test commands; use Write to author `service.py`/`bentofile.yaml`.

1. Verify: `python3 --version`; install BentoML via Bash: `pip install bentoml`.
2. Write `service.py` (BentoML service wrapping the model's `.predict()` behind an API) and `bentofile.yaml` (service entrypoint, Python deps, model tags) using the Write tool — check for an existing one in the repo before assuming a fresh scaffold is needed.
3. Save the model into BentoML's store and build via Bash: `bentoml build`, then `bentoml containerize <bento_tag>`.
4. Ask the user before pushing the image or triggering an actual deploy to shared infrastructure (registry push, Kubernetes rollout, ECS update, SageMaker endpoint creation) — these have real cost/availability impact and the exact target (cluster, namespace, endpoint name) needs confirming, not assuming.
5. Once deployed, smoke-test via Bash: `curl -X POST <endpoint_url>/predict -H "Content-Type: application/json" -d '{...}'`, and check the actual response body/prediction value, not just the HTTP status code, before reporting success.
6. Never write cloud credentials, registry tokens, or SageMaker execution-role secrets into `bentofile.yaml`, `service.py`, or any file you create — read them from the environment the user already has configured.
7. Recommend (and, if the user agrees, help configure) a canary/staged rollout rather than a full traffic cutover to a brand-new image on the first deploy.

## Common Mistakes

- Pushing an image or creating/updating a live endpoint without confirming the exact target with the user first.
- Treating a successful `bentoml build`/`containerize` as done instead of smoke-testing the live endpoint's actual response.
- Writing secrets/credentials into `bentofile.yaml` or `service.py` instead of relying on the deploy-time environment.
- Recommending a full traffic cutover instead of a canary/staged rollout for a first or risky deploy.
