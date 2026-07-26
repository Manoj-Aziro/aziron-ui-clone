# Aziron Pulse Review

VS Code-compatible extension for rendering Pulse PR review findings in VS Code, Cursor, and the
embedded Pulse code-server workspace.

## Capabilities

- Loads the matching Pulse PR review from the local workspace repo, branch, and HEAD SHA.
- Uses `GET /api/v1/pulse/editor/reviews` first, then loads
  `GET /api/v1/pulse/sessions/:sessionId/editor-comments` when the lookup returns a summary.
- Requires an exact repo, branch/head ref, and HEAD SHA match before rendering comments; PR number
  selection is not part of the normal flow.
- Renders Pulse findings as diagnostics, inline comment threads, and quick fixes.
- Connects through Aziron SSO and stores only the scoped Pulse editor token in
  VS Code/Cursor SecretStorage.
- Exports a repo-local CLI token to `.git/aziron-pulse/editor-token.json` for pre-commit
  review. The file is outside the worktree and must not be copied into source control.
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

- `Pulse: Connect` - opens browser SSO, returns to VS Code/Cursor, then loads the local matching review.
- `Pulse: Export CLI Token` - writes the current scoped editor token to this repo's `.git`
  metadata so `npm run pulse:precommit-review` can authenticate without a shell environment token.
- `Pulse: Load Review Comments` - reloads comments from the current workspace repo, branch, and HEAD.
- `Pulse: Open Finding in Pulse`
- `Pulse: Generate Fix`
- `Pulse: Clear Comments`
- `Pulse: Select Session` - manual fallback for a known Pulse session ID.

## stg01 Embedded IDE Rollout

1. Rotate any shared stg01 password that was exposed in chat or tickets.
2. Deploy the Pulse backend endpoint:
   - `POST /api/v1/pulse/editor/token`
   - `GET /api/v1/pulse/sessions/:sessionId/editor-comments`
   - `GET /api/v1/pulse/editor/reviews?repo_full_name=&branch_name=&head_sha=&match_mode=exact`
   - `POST /api/v1/pulse/sessions/local-review`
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
`vscode://aziron.aziron-pulse-review/auth/callback`. If the browser already has an
active Aziron session, the login page redirects back without asking the user to sign
in again. The extension exchanges the temporary Aziron app token for a scoped Pulse
editor token via `POST /api/v1/pulse/editor/token`, stores it in SecretStorage, and
then fetches the matching PR review from the local Git remote, branch, and HEAD SHA.

Local pre-commit review uses `npm run pulse:precommit-review`, which sends the staged diff to
`POST /api/v1/pulse/sessions/local-review`. Run `Pulse: Export CLI Token` once per local repo after
`Pulse: Connect`; the hook reads `.git/aziron-pulse/editor-token.json`. `PULSE_EDITOR_TOKEN` still
works and takes precedence for CI or one-off terminal use. During the rollout window the hook warns
and allows commits when auth or Pulse is unavailable, but blocks high-confidence critical/error
findings returned by Pulse. Set `PULSE_PRECOMMIT_REQUIRE_TOKEN=1` to block commits when no local
token is configured.

Do not log tokens or comment bodies. Operational logs should include only session id, repo, comment
count, and failure category.
