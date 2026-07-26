---
name: "Capacity and Load Planning"
description: "Run load tests and forecast capacity to size a service for peak and growth, surfacing bottlenecks and autoscaling limits; use before a launch, ahead of a traffic event, or when saturation alerts recur."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "devops"
tags: ["capacity", "load-testing", "k6", "autoscaling", "performance"]
icon: "trending-up"
prerequisites:
  - id: "k6-bin"
    label: "k6 load generator"
    check:
      kind: "binary"
      value: "k6"
      version: ">=0.45"
    severity: "warn"
    install: "brew install k6"
    docs: "https://grafana.com/docs/k6/latest/"
  - id: "kubectl-bin"
    label: "kubectl to read HPA and resource limits"
    check:
      kind: "binary"
      value: "kubectl"
      version: ">=1.24"
    severity: "warn"
    install: "brew install kubectl"
    docs: "https://kubernetes.io/docs/tasks/tools/"
---

# Capacity and Load Planning
Use this skill to size a service for expected peak and growth, find the breaking point before users do, and check that autoscaling can keep up.

## Inputs
Service name, current and projected traffic (RPS, concurrency, payload size), latency SLO, and current resource limits/HPA config. A representative load profile or recorded production traffic shape.

## Safety
- Never run load tests against production without explicit approval and a defined abort threshold.
- Prefer a staging or isolated environment; cap test RPS and set a kill switch.
- Do not disable rate limits or circuit breakers to inflate throughput numbers.
- Stop the test immediately if dependency error rates or SLOs breach the abort threshold.

## Workflow
1. Read current limits and autoscaling headroom:
   ```bash
   kubectl -n staging get hpa,deploy -l app=$SERVICE -o wide
   ```
2. Write a load profile that mirrors real traffic (ramp, steady, spike stages) targeting the staging endpoint.
3. Run a staged load test and capture latency percentiles and error rate at each step:
   ```bash
   k6 run --vus 50 --stage 2m:50,5m:200,2m:0 load.js
   ```
4. Identify the knee — the RPS where p99 latency or errors breach the SLO — and the bottleneck (CPU, connections, DB, downstream).
5. Recommend resource requests/limits, HPA targets, and any headroom for the projected peak with margin.

## Summary
Reports the measured saturation point, the limiting bottleneck, recommended resource and autoscaling settings, and the headroom against projected peak traffic.
