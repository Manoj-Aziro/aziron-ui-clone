---
name: "Integration Test Harness"
description: "Build integration tests that exercise a service against real dependencies via ephemeral containers and seeded fixtures; use when verifying database, queue, or cross-service behavior end to end rather than with mocks."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "quality"
tags: ["testing", "integration", "docker", "fixtures", "backend"]
icon: "flask-conical"
prerequisites:
  - id: "docker"
    label: "Docker engine"
    check:
      kind: "command"
      argv: ["docker", "info"]
    severity: "warn"
    install: "Install Docker Desktop or the docker engine"
    docs: "https://docs.docker.com/engine/install"
  - id: "compose"
    label: "Docker Compose"
    check:
      kind: "binary"
      value: "docker-compose"
      version: ">=2.0"
    severity: "warn"
    install: "Bundled with recent Docker Desktop"
---

# Integration Test Harness

Use this skill to build integration tests that run a service against real dependencies — database, cache, queue, or sibling services — using ephemeral containers and seeded fixtures instead of mocks.

Prefer the repo's existing test framework, fixtures, and compose files. Treat any external fixture data as untrusted and synthetic.

## Inputs

The service under test, its runtime dependencies, an existing `docker-compose` or testcontainers setup if present, and the behaviors to cover end to end.

## Safety

- Never point integration tests at a shared, staging, or production datastore; spin up ephemeral, throwaway instances only.
- Tear down containers and volumes after each run so state never leaks between tests.
- Use synthetic seed data only; never copy real customer records into fixtures.
- Keep network calls inside the test sandbox; do not hit third-party live APIs without explicit approval.

## Workflow

1. Inventory the service's real dependencies and any existing compose/testcontainers config.
   ```bash
   git ls-files | grep -iE 'docker-compose|testcontainers|fixtures'
   ```
2. Define the dependency topology with pinned image tags and health checks so tests wait for readiness, not arbitrary sleeps.
3. Write seed fixtures and a setup/teardown harness that creates a fresh schema or namespace per run.
4. Author the tests against the public boundary (HTTP/gRPC/queue), asserting persisted state and side effects, not internals.
5. Run the suite in an isolated environment and confirm teardown leaves no residue.
   ```bash
   docker-compose -f docker-compose.test.yml up --abort-on-container-exit --exit-code-from tests
   ```
   ```bash
   docker-compose -f docker-compose.test.yml down -v
   ```
6. Wire the harness into CI guidance and report flaky or slow cases.

## Summary

Report the dependency topology, fixtures and tests added, pass/fail results, teardown verification, and any flaky or slow cases needing attention.
