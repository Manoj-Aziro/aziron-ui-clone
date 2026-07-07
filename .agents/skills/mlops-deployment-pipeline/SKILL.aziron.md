---
name: mlops-deployment-pipeline
description: Use when a trained model needs to be packaged and deployed to a serving endpoint (e.g. BentoML or SageMaker)
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
provider: aziron
---

# MLOps Deployment Pipeline (Aziron)

## Overview

Packages a trained model into a containerized serving artifact, deploys it to an endpoint, and smoke-tests the endpoint before considering the deployment done — turning a model file sitting on disk into something that actually answers requests. `aziron skill install mlops-deployment-pipeline` already ran the `binary:python3` precheck (and the `binary:aws` check, if applicable) below before this skill was deployed.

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

The `python3` prerequisite blocks install; `aws-cli` only warns since it's only needed for the SageMaker deployment path — skip it entirely if this deployment targets BentoML/Docker/Kubernetes instead. If SageMaker is the actual target and the warning fired, pair this skill with `aws-environment-setup` to finish configuring credentials first.

## Workflow

1. Confirm Python and install BentoML: `pip install bentoml` for the BentoML path (the concrete example this skill walks through); if targeting SageMaker instead, confirm the `aws-cli` warning has been resolved via `aws-environment-setup` before continuing.
2. Save the evaluated, promotion-ready model into BentoML's model store (`bentoml.sklearn.save_model(...)` or equivalent), write `service.py`, then `bentoml build` and `bentoml containerize <bento_tag>`.
3. Deploy the resulting image via whatever the team's environment already uses (Kubernetes, ECS, BentoCloud, or SageMaker's `create-model`/`create-endpoint-config`/`create-endpoint` flow) — this skill doesn't prescribe the target infra, only the packaging and validation steps around it.
4. Smoke-test the live endpoint with a real request and confirm both the status code and the actual prediction payload before reporting the deployment as done.
5. Roll out behind a canary/staged mechanism rather than switching all traffic to the new version immediately; for CI-driven deploys installing this skill non-interactively, make the canary step (and its rollback path) part of the pipeline definition, not a manual follow-up.

## Common Mistakes

- Treating the `warn`-severity `aws-cli` check as blocking when the deployment target is BentoML/Docker, not SageMaker — it's only relevant to the SageMaker path.
- Treating a successful `bentoml build`/`containerize` as the finish line instead of smoke-testing the live endpoint.
- Deploying a new model version straight to 100% of traffic instead of a canary/staged rollout.
- Baking credentials/secrets into the Docker image or `bentofile.yaml` instead of injecting them at deploy time.
