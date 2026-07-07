---
name: api-contract-design-review
description: Use when designing or reviewing a new API contract before implementation begins
category: architecture
kit: architect
role: Architect
provider: codex
---

# API Contract Design Review (Codex CLI)

## Overview

Drafts or reviews an API's OpenAPI contract schema-first, lints it for structural issues, and checks it for breaking-change risk against the previously published version before any implementation code is written.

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

## Workflow

Draft/edit the OpenAPI file with `apply_patch`; run lint and diff commands through Codex's sandboxed shell exec tool. `npx @redocly/cli` may need to fetch the package from the registry the first time — if the sandbox blocks network egress, this step will fail and should be escalated to the user rather than skipped silently.

1. Check for an existing OpenAPI file via shell exec (`find . -iname 'openapi.y*ml'`); if none exists, draft it schema-first with `apply_patch` — paths, request/response schemas, and status codes before any handler code exists. See the worked example below for shape.
2. Lint it: `npx @redocly/cli lint openapi.yaml`. If this fails due to sandbox network restrictions, tell the user the exact command to run outside the sandbox instead of treating the spec as unlinted-but-fine.
3. Check breaking-change risk: `git diff origin/main -- openapi.yaml`. Read the previous version's content directly (not just the diff) to judge real-world impact on existing clients.
4. Recommend a versioning strategy (URL-path `/v2/...` vs. a version header) consistent with whatever convention the rest of the API already uses — check existing routes/headers in the sandboxed workspace rather than assuming.
5. Report the lint results, breaking-change assessment, and versioning recommendation to the user for sign-off — do not start implementing the handlers as part of this skill.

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

- Writing the implementation first and generating the OpenAPI spec from code afterward — this skill is schema-first; draft and review the contract before any handler exists.
- Treating "adding a field" as always safe — adding a *required* request field, or a new enum value a client must exhaustively handle, is breaking.
- Assuming the lint step ran cleanly when it actually failed silently due to sandbox network restrictions on `npx` fetching the package.
- Drifting into writing the actual endpoint implementation instead of stopping at the reviewed contract and recommendation.
