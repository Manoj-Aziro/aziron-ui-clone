---
name: docker-containerization-workflow
description: Use when a service's container image needs to be built, run, or published to a registry
category: devops
kit: devops-engineer
role: DevOps Engineer
provider: aziron
---

# Docker Containerization Workflow (Aziron)

## Overview

Builds a service into a multi-stage container image, runs it (standalone or via Compose), and publishes it to a registry with an immutable tag — the standard build/run/publish loop for a containerized service. `aziron skill install docker-containerization-workflow` already ran the `binary:docker`/`docker info` prechecks below before this skill was deployed — this document is what to do next.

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
      "check": { "kind": "binary", "value": "docker" },
      "severity": "block",
      "install": "https://docs.docker.com/engine/install/",
      "docs": "https://docs.docker.com/reference/cli/docker/",
      "setup": [
        {
          "id": "install-docker",
          "label": "Install Docker Desktop (macOS via Homebrew)",
          "kind": "command",
          "argv": ["brew", "install", "--cask", "docker"]
        }
      ]
    },
    {
      "id": "docker-daemon",
      "label": "Docker daemon is running and reachable",
      "check": {
        "kind": "command",
        "argv": ["docker", "info"]
      },
      "severity": "warn",
      "docs": "https://docs.docker.com/config/daemon/",
      "setup": [
        {
          "id": "start-docker",
          "label": "Start Docker Desktop",
          "kind": "command",
          "argv": ["open", "-a", "Docker"]
        }
      ]
    }
  ]
}
```

The `docker-cli` prerequisite blocks install; `docker-daemon` only warns and offers the "start Docker Desktop" setup step interactively through `aziron skill install`'s prompt flow.

## Workflow

1. If the daemon warning fired during install, start Docker Desktop (or `sudo systemctl start docker` on Linux) and re-run `docker info` to confirm.
2. Write or confirm the multi-stage Dockerfile (build stage with full toolchain, slim runtime stage copying only build output and runtime deps).
3. Build with an immutable tag: `docker build -t <registry>/<image>:<git-sha-or-semver> .`, then verify locally with `docker compose up --build`.
4. Publish: `docker login <registry>` then `docker push <registry>/<image>:<tag>`.
5. For CI runners installing this skill non-interactively, authenticate the registry via the runner's secret store (e.g. `docker login` with a CI-scoped token/OIDC) rather than an interactive login.

## Common Mistakes

- Treating the `warn`-severity daemon check as "done" — a warning means Docker is installed, not that the daemon is up yet.
- Relying on `:latest` for a deployed environment instead of an immutable tag (git SHA, semver).
- Building without a `.dockerignore`, bloating the build context and image layers.
- Publishing from a single-stage Dockerfile that ships build toolchains into the production image.
