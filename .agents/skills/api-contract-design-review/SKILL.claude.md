---
name: api-contract-design-review
description: Use when designing or reviewing a new API contract before implementation begins
category: architecture
kit: architect
role: Architect
provider: claude
---

# API Contract Design Review (Claude Code)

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

Use Write/Edit to draft the OpenAPI file, Bash for `npx @redocly/cli lint` and `git diff`, and Read to review the previous committed version and any existing handler code before flagging breaking changes.

1. Use Read to check whether an OpenAPI file already exists for this service; if not, use Write to draft it schema-first — define paths, request/response schemas, and status codes before any handler code exists. See the worked example below for shape.
2. Lint via Bash: `npx @redocly/cli lint openapi.yaml`. Fix invalid `$ref`s, missing required fields, and undocumented responses before requesting review.
3. Check breaking-change risk via Bash: `git diff origin/main -- openapi.yaml`, and use Read on the previous version and any generated client/server code to judge real-world impact, not just the textual diff.
4. Recommend a versioning strategy (URL-path `/v2/...` vs. a version header) for any breaking change, consistent with however the rest of the API already versions itself — check existing paths/headers via Read rather than assuming.
5. Report the lint results, the breaking-change assessment, and the versioning recommendation to the user for sign-off — do not start implementing the handlers as part of this skill.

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
- Recommending a versioning scheme inconsistent with what the rest of the API already uses instead of checking the existing convention first.
- Drifting into writing the actual endpoint implementation instead of stopping at the reviewed contract and recommendation.
