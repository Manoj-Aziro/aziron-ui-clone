---
name: "ML Model Serving & Deployment"
description: "Packages a validated model into a versioned, containerized inference service with health checks, contract tests, and a safe rollout. Use when deploying a model to staging or production."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "devops"
tags: ["mlops", "deployment", "docker", "k8s", "serving"]
icon: "rocket"
prerequisites:
  - id: "docker"
    label: "Docker available"
    check:
      kind: "binary"
      value: "docker"
      version: ">=20.10"
    severity: "block"
    install: "Install Docker Desktop or the docker engine"
  - id: "kubectl"
    label: "kubectl available for k8s targets"
    check:
      kind: "binary"
      value: "kubectl"
    targets: ["claude", "codex", "aziron"]
    severity: "warn"
    install: "Install kubectl and configure a kubeconfig context"
  - id: "registry-auth"
    label: "Container registry reachable"
    check:
      kind: "command"
      argv: ["docker", "info"]
    severity: "warn"
    install: "Run docker login against your target registry"
---

# ML Model Serving & Deployment
Use this skill to package an evaluated model into a versioned, containerized inference service and roll it out safely.

Only deploy a model that passed the evaluation gate; carry the model version, dataset hash, and git SHA through to the deployed artifact.

## Inputs
The promoted model artifact and its version, the inference contract (input/output schema), the serving framework (FastAPI, TorchServe, Triton, BentoML), the target environment (staging/prod), and resource limits.

## Safety
- Never deploy straight to production without staging validation and explicit approval.
- Do not bake secrets or model registry tokens into the image; inject via env or mounted secrets.
- Pin the model version and base image by digest; reject `latest` tags for reproducibility.
- Use a canary or blue/green rollout with an automatic rollback path; never hard-cut all traffic.

## Workflow
1. Wrap the model behind a typed inference API with input validation, a `/healthz` liveness and `/readyz` readiness probe, and structured request/latency logging.
2. Build a reproducible image: pin base image and dependencies, embed the model version and git SHA as labels, and run `docker build`.
3. Run contract tests against the container locally: valid payloads, malformed input, batch vs single, and a latency/throughput smoke check.
4. Push the digest-pinned image and deploy to staging with resource limits, autoscaling bounds, and the readiness probe wired in.
5. Validate in staging: prediction parity against the eval set, p50/p95 latency, and error-rate budget; require sign-off before prod.
6. Roll out to production as a canary or blue/green slice, watch metrics, and document the one-command rollback.

## Summary
Reports the deployed image digest and model version, contract-test and staging-validation results, latency/throughput numbers, the rollout strategy used, and the rollback procedure.
