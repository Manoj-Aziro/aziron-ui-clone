---
name: docker-containerization-workflow
description: Use when a service's container image needs to be built, run, or published to a registry
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: codex
---

# Docker Containerization Workflow (Codex CLI)

## Overview

Builds a service into a multi-stage container image, runs it (standalone or via Compose), and publishes it to a registry with an immutable tag — the standard build/run/publish loop for a containerized service.

## When to Use

- A service needs a Dockerfile written or an existing one needs fixing.
- An image needs to be built, run locally, and verified before pushing.
- An image needs to be published to a registry as part of a release.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "docker-cli",
      "label": "Docker CLI installed",
      "check": {"kind": "binary", "value": "docker"},
      "severity": "block",
      "install": "https://docs.docker.com/engine/install/",
      "docs": "https://docs.docker.com/reference/cli/docker/",
      "setup": [
        {"id": "install-docker", "label": "Install Docker Desktop (macOS via Homebrew)", "kind": "command", "argv": ["brew", "install", "--cask", "docker"]}
      ]
    },
    {
      "id": "docker-daemon",
      "label": "Docker daemon is running and reachable",
      "check": {"kind": "command", "argv": ["docker", "info"]},
      "severity": "warn",
      "docs": "https://docs.docker.com/config/daemon/",
      "setup": [
        {"id": "start-docker", "label": "Start Docker Desktop", "kind": "command", "argv": ["open", "-a", "Docker"]}
      ]
    }
  ]
}
```

## Workflow

Run `docker`/`docker compose` commands through Codex's shell exec tool. The daemon socket may be unreachable inside a restricted sandbox even when Docker is installed on the host — a failed `docker info` there means escalate, not necessarily "not installed."

1. Run `docker info` first. If it fails, tell the user to start Docker Desktop/`dockerd` themselves (or run this skill outside the sandbox) and wait for confirmation.
2. Write the Dockerfile as multi-stage (build stage with the full toolchain, slim runtime stage copying only build output and runtime dependencies).
3. Build with an immutable tag: `docker build -t <registry>/<image>:<git-sha-or-semver> .` — avoid tagging only `:latest` for anything meant to be deployed.
4. Verify locally: `docker compose up --build`, check logs/health, then bring it down.
5. Treat `docker push` as a consequential, irreversible action requiring approval — confirm the registry and tag before running it, since it publishes an artifact other systems may immediately consume.

## Common Mistakes

- Assuming a `docker info` failure inside the sandbox means Docker isn't installed, when it may just be a blocked socket/network path requiring escalation.
- Running `docker push` without explicit approval — it's a write action against a shared registry, not a local, reversible step.
- Single-stage Dockerfiles that ship build tools and dev dependencies into production images.
- Missing `.dockerignore`, bloating the build context.
