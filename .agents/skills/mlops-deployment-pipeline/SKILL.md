---
name: mlops-deployment-pipeline
description: Use when a trained model needs to be packaged and deployed to a serving endpoint (e.g. BentoML or SageMaker)
category: data-ml
kit: data-ml-engineer
role: Data/ML Engineer
---

# MLOps Deployment Pipeline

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

Python blocks because packaging tooling (BentoML) is Python-based; the AWS CLI only warns since it's only needed for the SageMaker deployment path, not the BentoML path this workflow uses as its worked example.

## Workflow

1. Confirm Python: `python3 --version`. Install BentoML: `pip install bentoml`.
2. Write a `service.py` defining the BentoML service: load the model, wrap it in a `bentoml.Service`, and expose an API endpoint (e.g. `@svc.api(input=JSON(), output=JSON())`) that calls `.predict()` on the loaded model.
3. Save the trained model into BentoML's local model store so `service.py` can reference it by tag: `bentoml models import model.bentomodel` (or `bentoml.sklearn.save_model("my_model", model)` at the end of training, immediately after the evaluation skill confirms the candidate clears its baseline).
4. Build the deployable artifact: `bentoml build` — reads `bentofile.yaml` (service, Python packages, model tags) and produces a versioned Bento in the local store.
5. Containerize it: `bentoml containerize <bento_tag>` — produces a Docker image with the model, service code, and runtime baked in.
6. Deploy the image to the target environment — push it to the registry (`docker push`) and roll it out via whatever the team already uses (Kubernetes deployment, ECS service update, `bentoml deploy` to BentoCloud, etc.). For a SageMaker-based deployment instead of BentoML/Docker directly, package the model per SageMaker's expected format and deploy with `aws sagemaker create-model` / `create-endpoint-config` / `create-endpoint`, or the SageMaker Python SDK's `Model.deploy(...)`.
7. Smoke-test the live endpoint with a real request before calling the deployment done: `curl -X POST <endpoint_url>/predict -H "Content-Type: application/json" -d '{"...": "..."}'` and confirm the response shape and a sane prediction value, not just a 200 status.
8. Roll out behind whatever mechanism limits blast radius (canary, blue/green, a small traffic percentage) rather than switching 100% of traffic to a brand-new image immediately.

## Common Mistakes

- Treating a successful `bentoml build`/`containerize` as the finish line — an image that builds isn't the same as an endpoint that serves correct predictions; always smoke-test the live endpoint.
- Deploying a new model version straight to 100% of traffic instead of a canary/staged rollout — a broken model takes down the whole endpoint at once.
- Baking credentials/secrets into the Docker image or `bentofile.yaml` instead of injecting them at deploy time via the environment or a secret manager.
- Skipping the input/output schema check during the smoke test — a 200 response with a malformed or nonsensical prediction body is not a passing test.
