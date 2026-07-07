---
name: api-contract-design-review
description: Use when designing or reviewing a new API contract before implementation begins
category: architecture
kit: architect
role: Architect
provider: aziron
---

# API Contract Design Review (Aziron)

## Overview

Drafts or reviews an API's OpenAPI contract schema-first, lints it for structural issues, and checks it for breaking-change risk against the previously published version before any implementation code is written. `aziron skill install api-contract-design-review` already ran the `git` (block) and `npx` (warn) prechecks below before this skill was deployed.

## When to Use

- A new endpoint, service, or API version is being designed and no contract exists yet.
- An existing OpenAPI spec is being changed and it's unclear whether the change is backward-compatible.
- A reviewer needs to sign off on an API shape before backend implementation starts.

## Prerequisites

```json aziron-setup
{
  "prerequisites": [
    {
      "id": "git",
      "label": "git installed (to diff the contract against its previously published version)",
      "check": {"kind": "binary", "value": "git"},
      "severity": "block",
      "docs": "https://git-scm.com/doc"
    },
    {
      "id": "npx",
      "label": "npx available (runs @redocly/cli lint without a permanent install)",
      "check": {"kind": "binary", "value": "npx"},
      "severity": "warn",
      "install": "https://nodejs.org/en/download",
      "docs": "https://redocly.com/docs/cli/"
    }
  ]
}
```

If the `npx` warning fired during install, either install Node.js so `npx` resolves, or use a globally installed `redocly` CLI (or another OpenAPI linter) in its place — linting is a quality step, not a hard dependency for drafting the contract.

## Workflow

1. Draft the contract schema-first, before writing any handler code: define paths, request/response schemas, and status codes in an OpenAPI file (e.g. `openapi.yaml`) — see the worked example below for shape.
2. Lint the spec: `npx @redocly/cli lint openapi.yaml`, or the equivalent globally installed linter if the `npx` check warned. Fix invalid `$ref`s, missing required fields, and undocumented responses before requesting review.
3. Check for breaking-change risk against the previous version: `git diff origin/main -- openapi.yaml`. Flag removed fields/endpoints, narrowed types, newly-required request fields, or changed status codes as breaking.
4. Decide and document the versioning strategy for this change: a genuinely breaking change needs a new version — URL-path (`/v2/...`) or a version header — rather than mutating the existing contract in place.
5. Circulate the spec, plus lint and diff output, for review before any implementation PR.

Worked example (inline OpenAPI snippet):

```yaml
openapi: 3.1.0
info:
  title: Widgets API
  version: "1.0.0"
paths:
  /widgets/{id}:
    get:
      operationId: getWidget
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string }
      responses:
        "200":
          description: Widget found
          content:
            application/json:
              schema:
                type: object
                required: [id, name]
                properties:
                  id: { type: string }
                  name: { type: string }
        "404":
          description: Widget not found
```

## Common Mistakes

- Writing the implementation first and generating the OpenAPI spec from code afterward — this skill is schema-first; the contract must exist and be reviewed before handlers are written.
- Treating "adding a field" as always safe — adding a *required* request field, or a new enum value a client must exhaustively handle, is breaking.
- Bumping the version number without a real versioning-strategy decision (URL vs. header) — pick one for the whole API and stay consistent.
- Treating the `warn`-severity `npx` check as a hard blocker — a globally installed linter or manual review is an acceptable substitute for the lint step.
