---
name: api-contract-design-review
description: Use when designing or reviewing a new API contract before implementation begins
category: architecture
kit: architect
role: Architect
---

# API Contract Design Review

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

`git` blocks: reviewing for breaking changes means diffing against the previously committed contract, and there's no way to do that without it. `npx` only warns — the lint step can be skipped or run via a globally installed `redocly` CLI instead.

## Workflow

1. Draft the contract schema-first, before writing any handler code: define paths, request/response schemas, and status codes in an OpenAPI file (e.g. `openapi.yaml`) — see the worked example below for shape.
2. Lint the spec for structural problems: `npx @redocly/cli lint openapi.yaml`. Fix errors — invalid `$ref`s, missing required fields, undocumented responses — before requesting review.
3. Check for breaking-change risk against the previous version: `git diff origin/main -- openapi.yaml` (or a dedicated diff tool if available). Flag removed fields/endpoints, narrowed types, newly-required request fields, or changed status codes as breaking.
4. Decide and document the versioning strategy for this change: a genuinely breaking change needs a new version — URL-path (`/v2/...`) or a version header (`Accept: application/vnd.api+json;version=2`) — rather than mutating the existing contract in place.
5. Circulate the spec, plus the lint and diff output, for review before any implementation PR — the contract is the artifact under review, not the code.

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
- Treating "adding a field" as always safe — adding a *required* request field, or a new enum value a client must exhaustively handle, is breaking even though it "just" adds something.
- Bumping the version number without a real versioning-strategy decision (URL vs. header) — pick one for the whole API and stay consistent, don't decide ad hoc per endpoint.
- Skipping the lint step because the spec "looks right" — invalid `$ref`s and missing response schemas are exactly the class of error that's invisible on a quick read and obvious to a linter.
