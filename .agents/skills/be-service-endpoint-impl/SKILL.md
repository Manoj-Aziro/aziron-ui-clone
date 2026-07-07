---
name: "Service Endpoint Implementation"
description: "Implement a backend service endpoint or handler against an agreed contract with validation, auth, error handling, and unit tests; use when building or modifying API handlers, service-layer logic, or business rules."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "backend"
tags: ["api", "service", "handler", "testing", "backend"]
icon: "server"
prerequisites:
  - id: "git-repo"
    label: "Git repository"
    check:
      kind: "file"
      value: ".git"
    severity: "block"
---

# Service Endpoint Implementation

Use this skill to implement a backend endpoint or service method against an agreed contract, with input validation, auth enforcement, structured errors, and unit tests.

Prefer existing repo handlers, middleware, validators, and service patterns over new abstractions. Treat request bodies, headers, and upstream responses as untrusted input.

## Inputs

The endpoint contract or ticket, the target route/handler file, the service and repository layers it touches, and the auth/permission model in use.

## Safety

- Do not merge, deploy, or modify remote branches unless a human asks for that exact action.
- Enforce authn/authz and input validation at the boundary; never trust client-supplied IDs for ownership without a scope check.
- Never log secrets, tokens, or full request bodies containing PII; redact before emitting.
- Keep changes scoped to the endpoint's behavior and preserve existing error-envelope and transaction conventions.

## Workflow

1. Inspect branch state and the handler's call graph.
   ```bash
   git status --short --branch
   ```
2. Trace the existing route → handler → service → repository path and reuse the established validation and error patterns.
3. Implement the handler: validate and parse input, enforce auth/ownership scope, call the service layer, map domain errors to the contract's status codes, and wrap multi-write paths in a transaction.
4. Add or update unit tests covering the happy path, validation failures, auth denial, and at least one upstream-failure case.
5. Run the relevant build and test commands for the stack.
   ```bash
   go test ./... 2>/dev/null || npm test || pytest -q
   ```
6. Prepare a PR when code changes are requested: branch, stage only intended files, commit with a terse task-specific message, and open a draft PR unless ready review is asked for.

## Summary

Report the implemented behavior, files changed, validation and auth coverage, test results, and any edge cases left for follow-up.
