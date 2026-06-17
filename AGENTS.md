## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, invoke the `skill` tool with `skill: "graphify"` before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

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
