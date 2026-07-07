---
name: docker-containerization-workflow
description: Use when a service's container image needs to be built, run, or published to a registry
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: copilot
---

# Docker Containerization Workflow (GitHub Copilot)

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

Run `docker`/`docker compose` commands through the VS Code integrated terminal ("Run in Terminal"); edit the Dockerfile/compose file as normal file edits.

1. Run `docker info` in the terminal first. If it fails, ask the user to start Docker Desktop (or `dockerd`) themselves — Copilot cannot launch a GUI application on the user's behalf.
2. Write the Dockerfile as multi-stage (build stage with the full toolchain, slim runtime stage copying only build output and runtime dependencies).
3. Build with an immutable tag: `docker build -t <registry>/<image>:<git-sha-or-semver> .` — avoid tagging only `:latest` for anything meant to be deployed.
4. Verify locally: `docker compose up --build`, check logs/health, then bring it down.
5. Before running `docker push`, confirm the registry and tag with the user in chat — publishing is a one-way action other systems may immediately consume.

## Common Mistakes

- Trying to start the Docker daemon from a terminal command that assumes a GUI session is already there — ask the user instead.
- Pushing without confirming the registry/tag first — a wrong registry or an accidental `:latest` overwrite is hard to walk back.
- Single-stage Dockerfiles that ship build tools and dev dependencies into production images.
- Missing `.dockerignore`, bloating the build context.
