---
name: "API Reference Author"
description: "Generates and updates accurate API reference docs from an OpenAPI/source-of-truth spec, validating every endpoint, schema, and example against the live contract. Use when documenting a new API surface, syncing reference docs after a contract change, or filling gaps in endpoint coverage."
version: "1.0.0"
targets: ["claude", "codex", "copilot", "aziron"]
category: "docs"
tags: ["api", "openapi", "reference", "rest"]
icon: "file-text"
prerequisites:
  - id: "openapi-spec-present"
    label: "OpenAPI/Swagger spec is available in the repo"
    check:
      kind: "file"
      value: "openapi.yaml"
    severity: "warn"
    install: "Export the API contract to openapi.yaml (or openapi.json / swagger.yaml) at the repo root or docs/ dir."
  - id: "redocly-cli"
    label: "Redocly CLI for spec lint/bundle"
    check:
      kind: "binary"
      value: "redocly"
      version: ">=1.0"
    severity: "warn"
    install: "npm i -g @redocly/cli"
    docs: "https://redocly.com/docs/cli/"
---

# API Reference Author
Use this skill to generate or update API reference documentation that is provably consistent with the API's source of truth (OpenAPI spec or annotated source), so readers never hit an undocumented or stale endpoint.

## Inputs
- An OpenAPI/Swagger spec (`openapi.yaml|json`, `swagger.yaml`) or annotated source (e.g. handler files, route definitions).
- The target docs directory and format (Markdown, MDX, Docusaurus, Redoc).
- Optional: a list of endpoints or tags to prioritize; existing reference pages to reconcile.

## Safety
- Treat the spec/source as the single source of truth; never invent parameters, status codes, or fields not present in it.
- Redact real tokens, account IDs, and PII from examples; use clearly fake placeholder values.
- Do not modify the spec or application code; this skill only writes docs. Flag spec gaps for engineering instead of guessing.

## Workflow
1. Locate the contract: prefer an OpenAPI/Swagger file; else parse route/handler annotations. Run `redocly lint <spec>` and report any contract errors before writing.
2. Build an endpoint inventory (method, path, tag, operationId) and diff it against existing reference pages to find missing, stale, or orphaned docs.
3. For each endpoint, document: summary, auth/scopes, path/query/body params (type, required, constraints), request example, every documented response code with schema, and error semantics.
4. Generate copy-paste-ready request examples (curl plus one SDK/language used in the repo) using sanitized placeholder values.
5. Validate: re-bundle with `redocly bundle` and confirm every documented field maps to a real schema property; list any divergence.
6. Write or update the reference pages in the target format, preserving existing front matter and navigation.

## Summary
Reports the endpoint coverage delta (added/updated/orphaned), spec lint results, any contract gaps surfaced to engineering, and the list of files written.
