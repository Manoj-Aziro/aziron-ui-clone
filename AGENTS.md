## Code intelligence: Atlas FIRST

This repo is indexed by Atlas (deterministic local code graph, answers cited to
file:line) via the shared workspace index — exposed as the `atlas` MCP server.

For ANY question about this repo's code — how something works, what calls what,
where a symbol is defined, blast radius, which tests cover it — query Atlas BEFORE
grep/find or reading files:

- `code_query` (question, workspace=/Users/damirdarasu/workspace/Aziron/aziron-ui) — cited context.
- `symbol` view=explain|snippet|callers|callees|refs — one symbol's body or graph edges.
- `search` (mode=hybrid) — name/text lookup; `impact` scope=cross_repo, `routes` — blast radius.
- Token control: detail=low, format=plain, max_tokens=N.

Trust the hit: on `status: ok` with citations, the body_excerpts ARE the evidence —
do not grep or re-read files Atlas already cited. Read a file only to EDIT it. Fall
back to file search only on no_index / insufficient / empty citations, and say so.

When the user types `/graphify`, invoke the `skill` tool with `skill: "graphify"` before doing anything else.

## Codex Desktop issue-to-PR

When the user gives a GitHub issue URL for `MsysTechnologiesllc/aziron-ui` and
asks Codex Desktop to find the RCA, implement a fix, validate, and create a PR,
follow `CODEX_DESKTOP_ISSUE_TO_PR.md`.

Rules:
- Use Codex Desktop/worktree flow; do not require `OPENAI_API_KEY`.
- Prefer the GitHub plugin for issue and comment reads/writes.
- Use local `gh` CLI as the fallback for push and PR creation.
- Use Chrome only for signed-in GitHub UI inspection or setup troubleshooting.
- Use Computer Use only for GUI-only setup or troubleshooting.
- Do not auto-merge.
