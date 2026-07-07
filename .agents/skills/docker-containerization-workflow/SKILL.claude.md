---
name: docker-containerization-workflow
description: Use when a service's container image needs to be built, run, or published to a registry
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: claude
---

# Docker Containerization Workflow (Claude Code)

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

Use the Bash tool for `docker`/`docker compose` commands, and Write/Edit for the Dockerfile and compose file themselves.

1. Check `docker info` before doing anything else. If it fails, **stop and ask the user** to start Docker Desktop (or `dockerd`) themselves — you cannot start a GUI application or an OS service from the Bash tool's sandboxed execution in most environments.
2. Write the Dockerfile as multi-stage (a build stage with the full toolchain, a slim runtime stage copying only build output and runtime dependencies) — never a single stage that ships compilers into the final image.
3. Build with an immutable tag: `docker build -t <registry>/<image>:<git-sha-or-semver> .`. Never build and push with only a `:latest` tag for anything meant to be deployed.
4. Verify locally before publishing: `docker compose up --build`, check logs/health, then bring it down.
5. Before running `docker push`, confirm with the user which registry and tag you're about to publish to — publishing is a one-way action that other systems may immediately consume.

## Common Mistakes

- Trying to start the Docker daemon/Desktop yourself via Bash instead of asking the user — it typically requires a GUI session or elevated service control this tool doesn't have.
- Pushing an image without confirming the registry/tag with the user first — a wrong registry or an accidental `:latest` overwrite is hard to walk back once other systems pull it.
- Writing a single-stage Dockerfile that leaks build tools and dev dependencies into the shipped image.
- Forgetting `.dockerignore`, bloating the build context with `.git`/`node_modules`/local artifacts.
