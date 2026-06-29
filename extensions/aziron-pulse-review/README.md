# Aziron Pulse Review

VS Code-compatible extension for rendering Pulse PR review findings in VS Code, Cursor, and the
embedded Pulse code-server workspace.

## Capabilities

- Loads `GET /api/v1/pulse/sessions/:sessionId/editor-comments`.
- Falls back to repo/head discovery through `GET /api/v1/pulse/editor/reviews`.
- Renders Pulse findings as diagnostics, inline comment threads, and quick fixes.
- Connects through Aziron SSO and stores only the scoped Pulse editor token in
  VS Code/Cursor SecretStorage.
- Supports deep links:
  - `vscode://aziron.aziron-pulse-review/open?sessionId=...&findingId=...`
  - `cursor://aziron.aziron-pulse-review/open?sessionId=...&findingId=...`
- Exposes `azironPulse.setReviewComments` so the embedded Pulse bridge can push comments directly.

## Local Development

```bash
cd extensions/aziron-pulse-review
npm install
npx @vscode/vsce package
```

Install the generated `.vsix` in VS Code or Cursor. For Cursor, use its VS Code extension import
flow if direct `.vsix` installation is not available in the current build.

## Commands

- `Pulse: Connect`
- `Pulse: Load Review Comments`
- `Pulse: Open Finding in Pulse`
- `Pulse: Generate Fix`
- `Pulse: Clear Comments`
- `Pulse: Select Session`

## stg01 Embedded IDE Rollout

1. Rotate any shared stg01 password that was exposed in chat or tickets.
2. Deploy the Pulse backend endpoint:
   - `POST /api/v1/pulse/editor/token`
   - `GET /api/v1/pulse/sessions/:sessionId/editor-comments`
   - `GET /api/v1/pulse/editor/reviews?repo_full_name=&head_sha=`
   - `POST /api/v1/pulse/sessions/:sessionId/findings/:findingId/fix`
3. Package this extension as a `.vsix`.
4. Install it in the code-server image used by Pulse runner pods.
5. Ensure the code-server postMessage bridge maps:
   - `review.comments.set` to `azironPulse.setReviewComments`
   - `review.comment.open` to `azironPulse.openFinding`
   - `review.fix.requested` from extension actions back to Pulse UI when needed
6. Enable `VITE_ENABLE_PULSE_EDITOR_COMMENTS=true` for stg01 UI.
7. Verify with a PR review session that has at least one `findings.comments[]` item.

`Pulse: Connect` opens Aziron in the browser and returns to the extension through
`vscode://aziron.aziron-pulse-review/auth/callback`. The extension exchanges the
temporary Aziron app token for a scoped Pulse editor token via
`POST /api/v1/pulse/editor/token`.

Do not log tokens or comment bodies. Operational logs should include only session id, repo, comment
count, and failure category.
