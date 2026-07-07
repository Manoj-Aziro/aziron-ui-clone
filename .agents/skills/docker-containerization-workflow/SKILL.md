---
name: docker-containerization-workflow
description: Use when a service's container image needs to be built, run, or published to a registry
category: devops
kit: devops-engineer
role: DevOps Engineer
---

# Docker Containerization Workflow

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

The `docker-cli` check blocks (no point continuing without the `docker` binary); `docker-daemon` only warns, since starting Docker Desktop/`dockerd` is commonly finished interactively after install.

## Workflow

1. Verify the CLI and daemon: `docker --version` then `docker info` — the second call fails fast with a clear error if the daemon isn't running.
2. Write a multi-stage Dockerfile so the shipped image doesn't carry build toolchains:
   ```dockerfile
   FROM node:20 AS build
   WORKDIR /app
   COPY package*.json ./
   RUN npm ci
   COPY . .
   RUN npm run build

   FROM node:20-slim
   WORKDIR /app
   COPY --from=build /app/dist ./dist
   COPY --from=build /app/node_modules ./node_modules
   CMD ["node", "dist/main.js"]
   ```
3. Build with an immutable tag, not just `latest`: `docker build -t <registry>/<image>:<git-sha-or-semver> .`
4. Run locally, or bring up the full stack: `docker compose up --build` (add `-d` to detach), using a `docker-compose.yml` that defines the service, port mappings, and env files.
5. Publish: `docker login <registry>`, then `docker push <registry>/<image>:<tag>` — only also push a floating tag like `:latest`/`:stable` if that's an explicit convention the team has agreed on.
6. Prefer immutable tags (git SHA, semver) for anything deployed; reserve `:latest` for local/dev convenience only.

## Common Mistakes

- Building without a `.dockerignore` — `node_modules`, `.git`, and build artifacts bloat the build context and can leak into layers.
- Relying on `:latest` for a deployed environment — it's not reproducible; a redeploy can silently pull a different image than what was tested.
- Single-stage Dockerfiles that ship compilers/dev dependencies into production images — larger attack surface and image size.
- Not checking `docker info`'s exit code in scripts — a build/push step then fails later with a confusing daemon-connection error instead of a clear "daemon not running" message up front.
