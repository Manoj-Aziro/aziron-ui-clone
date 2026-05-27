# Structured Fence Renderers

This layer progressively enhances specific fenced code blocks in chat output while preserving the markdown-first rendering path.

## Lifecycle

1. Streamdown parses markdown normally.
2. `rehypeStructuredFenceRenderer` inspects only rendered code blocks (`pre > code`).
3. Fence language is parsed (`chartjs`, `chartjs:v1`, etc.).
4. If the language exists in `FENCE_RENDERERS`, JSON payload is parsed and schema-validated.
5. Valid blocks are replaced with a `fence-renderer` node.
6. `StructuredFenceRenderer` re-validates payload and renders the registered component inside an error boundary.

## Streaming behavior

- Incomplete fenced blocks are common while tokens stream.
- If JSON parse fails or schema validation fails, no transform occurs.
- Streamdown keeps rendering the original raw code block.

## Fallback strategy

- Parse or validation failure in plugin: keep native code block rendering.
- Runtime renderer error: error boundary shows raw fenced content fallback.

## Security constraints

- No eval.
- No payload-driven component imports.
- `json-renderer` only supports strict whitelist blocks from schema.

## Add a new fenced renderer

1. Add schema in `schemas/`.
2. Add renderer component in `renderers/`.
3. Register both in `registry/fenceRenderers.js`.
4. Ensure parser token support follows `type[:version]` format.
5. Keep fallback-safe behavior: invalid payload must not break markdown rendering.
