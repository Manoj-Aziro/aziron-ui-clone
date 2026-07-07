---
name: api-contract-design-review
description: Use when designing or reviewing a new API contract before implementation begins
category: architecture
kit: architect
role: Architect
provider: copilot
---

# API Contract Design Review (GitHub Copilot)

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

Draft/edit the OpenAPI file in the VS Code editor; run lint and diff commands through the integrated terminal ("Run in Terminal").

1. Check the file explorer/workspace for an existing OpenAPI file; if none exists, draft it schema-first in the editor — paths, request/response schemas, and status codes before any handler code exists. See the worked example below for shape.
2. Lint via the terminal: `npx @redocly/cli lint openapi.yaml`. Fix invalid `$ref`s, missing required fields, and undocumented responses before requesting review.
3. Check breaking-change risk via the terminal: `git diff origin/main -- openapi.yaml`, and open the previous version side-by-side in the editor to judge real-world impact on existing clients, not just the textual diff.
4. Recommend a versioning strategy (URL-path `/v2/...` vs. a version header) consistent with whatever the rest of the workspace's API already uses — check existing routes/headers rather than assuming.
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
- Accepting an inline code-completion suggestion for the spec without checking it against the existing versioning convention in the workspace.
- Drifting into writing the actual endpoint implementation instead of stopping at the reviewed contract and recommendation.
