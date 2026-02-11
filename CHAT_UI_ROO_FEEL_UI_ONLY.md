# Chat UI Roo-Feel Update (UI-Only)

## Goal
Align `aziron-ui` chat presentation with Roo-like visual feel while keeping app behavior unchanged.

## Scope
Included:
- Better assistant markdown rendering (code blocks, lists, tables, links)
- Stream-state visual indicator ("Streaming")
- Event status cards for tool/thinking/search updates
- Scoped styling for chat markdown/event presentation

Excluded:
- No backend/API changes
- No Redux flow changes
- No `askResponse`/approval interactions
- No shared chat rendering component

## Files Changed
- `src/components/dashboard/chat-message.jsx`
- `src/components/agent/AgentChatSidebar.jsx`
- `src/index.css`

## Implementation Summary
1. Replaced `Streamdown` rendering in both chat surfaces with local `ReactMarkdown` usage.
2. Enabled markdown features via:
   - `remark-gfm`
   - `rehype-highlight`
3. Added local event mapping (per file) for:
   - `agent_thinking`
   - `tool_start` / `tool_execution_start`
   - `tool_complete` / `tool_execution_complete`
   - `vector_search_start` / `vector_search_progress` / `vector_search_complete`
4. Added streaming badge when `metadata.streaming === true`.
5. Preserved existing branches for:
   - Document preview messages
   - File attachment messages
   - Error messages
6. Added scoped classes in `src/index.css`:
   - `.chat-md` (markdown typography, code, table, blockquote spacing)
   - `.chat-event` (event card body rhythm)

## Validation Performed
- `npx eslint src/components/dashboard/chat-message.jsx src/components/agent/AgentChatSidebar.jsx`
- Auto-fix formatting + re-run lint (clean)

## Production Notes
- This is presentation-only and low-risk to backend behavior.
- Event card text relies on current `metadata.eventType`/`progressPct` payload shape.
- Markdown rendering now uses `react-markdown` pipeline in both surfaces for consistency.

## Reusable Prompt (UI-Only)
Use this prompt for future iterations:

```text
Work in ../aziro/aziron-ui.

Objective:
Make chat UI feel closer to Roo, but keep behavior unchanged.

Hard constraints:
- UI-only changes.
- Do not modify backend calls, slices, thunks, or orchestration logic.
- Do not implement askResponse or approval workflow.
- Do not introduce shared chat renderer components.
- Keep document preview, file attachments, and error rendering fully intact.

Files allowed:
- src/components/dashboard/chat-message.jsx
- src/components/agent/AgentChatSidebar.jsx
- src/index.css (scoped styles only)

Implement:
1) Local ReactMarkdown rendering in each file (remark-gfm + rehype-highlight).
2) Event cards for metadata.eventType (thinking/tool/search lifecycle).
3) Streaming badge when metadata.streaming is true.
4) Roo-like visual polish for spacing, markdown hierarchy, code blocks, tables, links.

Do not:
- Change API contracts.
- Change Redux state shape.
- Add approval buttons/actions.

Acceptance:
- Lint passes for changed files.
- Chat still renders document preview, file uploads, and errors correctly.
- No shared renderer files added.
```
