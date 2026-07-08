/* global fetch, module, require, URL, URLSearchParams */

const cp = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const vscode = require('vscode');

const execFile = promisify(cp.execFile);
const TOKEN_SECRET = 'azironPulse.accessToken';
const SSO_STATE_KEY = 'azironPulse.ssoState';
const LOAD_AFTER_CONNECT_KEY = 'azironPulse.loadAfterConnect';
const EXPORT_CLI_AFTER_CONNECT_KEY = 'azironPulse.exportCliAfterConnect';
const STATUS_PRIORITY = 100;
const EXTENSION_AUTHORITY = 'aziron.aziron-pulse-review';
const CLI_TOKEN_FILE_RELATIVE = path.join('aziron-pulse', 'editor-token.json');
const REVIEW_LOOKUP_STATES = new Set(['posted', 'completed']);
const EDITOR_TOKEN_SCOPES = [
  'pulse:comments:read',
  'pulse:fix:create',
  'pulse:local-review:create',
  'pulse:sessions:read',
];
const EDITOR_TOKEN_TTL_SECONDS = 8 * 60 * 60;

let runtime = null;

class PulseHttpError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'PulseHttpError';
    this.status = status;
  }
}

function normalizeBaseUrl(value) {
  return String(value || 'https://stg01.aziro.com').replace(/\/+$/, '');
}

function severityOf(value) {
  const severity = String(value || '').toLowerCase();
  if (severity === 'critical' || severity === 'error') return vscode.DiagnosticSeverity.Error;
  if (severity === 'warning' || severity === 'major') return vscode.DiagnosticSeverity.Warning;
  if (severity === 'info' || severity === 'note' || severity === 'minor') {
    return vscode.DiagnosticSeverity.Information;
  }
  return vscode.DiagnosticSeverity.Hint;
}

function workspaceRoot() {
  return vscode.workspace.workspaceFolders?.[0]?.uri;
}

function commentUri(pathName) {
  const root = workspaceRoot();
  if (!root || !pathName) return null;
  return vscode.Uri.joinPath(root, ...String(pathName).split('/').filter(Boolean));
}

function commentRange(comment) {
  const line = Math.max(Number(comment.line || 1) - 1, 0);
  return new vscode.Range(line, 0, line, 1);
}

function repoFromRemote(remote = '') {
  const clean = String(remote)
    .trim()
    .replace(/\.git$/, '');
  const https = clean.match(/github\.com[:/](.+\/.+)$/i);
  return https?.[1] || '';
}

function normalizeBranch(value) {
  const branch = String(value || '').trim();
  return branch && branch !== 'HEAD' ? branch : '';
}

function compactSha(value) {
  return String(value || '').slice(0, 7);
}

function normalizeLookupValue(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function firstString(...values) {
  return values.find((value) => String(value || '').trim()) || '';
}

async function gitValue(args) {
  const root = workspaceRoot();
  if (!root) return '';
  try {
    const { stdout } = await execFile('git', args, { cwd: root.fsPath });
    return stdout.trim();
  } catch {
    return '';
  }
}

async function discoverGitContext() {
  const [remote, head, branch, fallbackBranch] = await Promise.all([
    gitValue(['config', '--get', 'remote.origin.url']),
    gitValue(['rev-parse', 'HEAD']),
    gitValue(['branch', '--show-current']),
    gitValue(['rev-parse', '--abbrev-ref', 'HEAD']),
  ]);
  return {
    repo: repoFromRemote(remote),
    branch: normalizeBranch(branch) || normalizeBranch(fallbackBranch),
    head,
  };
}

async function getBaseUrl() {
  const configured = vscode.workspace
    .getConfiguration('azironPulse')
    .get('baseUrl', 'https://stg01.aziro.com');
  return normalizeBaseUrl(configured);
}

async function getToken(context) {
  let token = await context.secrets.get(TOKEN_SECRET);
  if (token) return token;
  await connect(context, { loadAfterConnect: true });
  return null;
}

async function requestJson(baseUrl, pathName, token, options = {}) {
  const response = await fetch(`${baseUrl}${pathName}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text.trim() || text };
    }
  }
  if (!response.ok) {
    throw new PulseHttpError(
      payload?.error || `Pulse request failed (${response.status})`,
      response.status
    );
  }
  return payload;
}

async function pulseFetch(context, pathName, options = {}) {
  const baseUrl = await getBaseUrl();
  const token = await getToken(context);
  if (!token) return null;
  try {
    return await requestJson(baseUrl, pathName, token, options);
  } catch (error) {
    if (error?.status === 401 || error?.status === 403) {
      await context.secrets.delete(TOKEN_SECRET);
      await connect(context, { loadAfterConnect: true });
      return null;
    }
    throw error;
  }
}

function createSsoState() {
  return crypto.randomUUID?.() || crypto.randomBytes(16).toString('hex');
}

function buildAuthCallbackUri(state) {
  const scheme = vscode.env.uriScheme || 'vscode';
  const query = new URLSearchParams({ state });
  return `${scheme}://${EXTENSION_AUTHORITY}/auth/callback?${query.toString()}`;
}

function buildLoginUrl(baseUrl, callbackUri) {
  const url = new URL('/login', `${baseUrl}/`);
  url.searchParams.set('redirect_uri', callbackUri);
  return url.toString();
}

function isAuthCallbackUri(uri) {
  return uri?.authority === EXTENSION_AUTHORITY && uri?.path === '/auth/callback';
}

async function exchangeAppTokenForEditorToken(context, appToken) {
  const baseUrl = await getBaseUrl();
  const payload = await requestJson(baseUrl, '/api/v1/pulse/editor/token', appToken, {
    method: 'POST',
    body: JSON.stringify({
      scopes: EDITOR_TOKEN_SCOPES,
      ttl_seconds: EDITOR_TOKEN_TTL_SECONDS,
    }),
  });
  const editorToken = payload?.access_token;
  if (!editorToken) {
    throw new Error('Pulse did not return an editor token.');
  }
  await context.secrets.store(TOKEN_SECRET, editorToken);
  return payload;
}

function buildCliTokenPayload({ token, baseUrl, gitContext, createdAt = new Date() }) {
  return {
    access_token: token,
    token_type: 'Bearer',
    base_url: normalizeBaseUrl(baseUrl),
    created_at: createdAt.toISOString(),
    scopes: EDITOR_TOKEN_SCOPES,
    repo_full_name: gitContext?.repo || '',
    branch_name: gitContext?.branch || '',
    head_sha: gitContext?.head || '',
  };
}

async function resolveCliTokenPath() {
  const root = workspaceRoot();
  if (!root) {
    throw new Error('Open a Git workspace before exporting the Pulse CLI token.');
  }
  const gitDir = await gitValue(['rev-parse', '--git-dir']);
  if (!gitDir) {
    throw new Error('Pulse could not find the Git metadata directory for this workspace.');
  }
  const absoluteGitDir = path.isAbsolute(gitDir) ? gitDir : path.resolve(root.fsPath, gitDir);
  return path.join(absoluteGitDir, CLI_TOKEN_FILE_RELATIVE);
}

async function writeCliTokenFile(context, token) {
  const [baseUrl, gitContext, tokenPath] = await Promise.all([
    getBaseUrl(),
    discoverGitContext(),
    resolveCliTokenPath(),
  ]);
  const payload = buildCliTokenPayload({ token, baseUrl, gitContext });
  await fs.promises.mkdir(path.dirname(tokenPath), { recursive: true });
  await fs.promises.writeFile(tokenPath, `${JSON.stringify(payload, null, 2)}\n`, {
    mode: 0o600,
  });
  await fs.promises.chmod(tokenPath, 0o600).catch(() => {});
  return tokenPath;
}

async function exportCliToken(context, options = {}) {
  const token = await context.secrets.get(TOKEN_SECRET);
  if (!token) {
    if (!options.skipConnect) {
      await context.globalState.update(EXPORT_CLI_AFTER_CONNECT_KEY, true);
      await connect(context, { loadAfterConnect: false });
      vscode.window.showInformationMessage(
        'Pulse sign-in is required. The CLI token will be exported after sign-in completes.'
      );
    }
    return null;
  }

  await writeCliTokenFile(context, token);
  vscode.window.showInformationMessage(
    'Pulse CLI token exported for this repo. npm run pulse:precommit-review can now use it.'
  );
  return true;
}

async function connect(context, options = {}) {
  const currentBase = await getBaseUrl();
  let baseUrl = currentBase;
  if (options.promptBaseUrl) {
    baseUrl = await vscode.window.showInputBox({
      title: 'Pulse base URL',
      value: currentBase,
      prompt: 'Use your Aziron Pulse URL.',
      ignoreFocusOut: true,
    });
    if (!baseUrl) return;
  }

  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
  const state = createSsoState();
  await vscode.workspace
    .getConfiguration('azironPulse')
    .update('baseUrl', normalizedBaseUrl, vscode.ConfigurationTarget.Global);
  await context.globalState.update(SSO_STATE_KEY, state);
  await context.globalState.update(LOAD_AFTER_CONNECT_KEY, Boolean(options.loadAfterConnect));

  const callbackUri = buildAuthCallbackUri(state);
  await vscode.env.openExternal(vscode.Uri.parse(buildLoginUrl(normalizedBaseUrl, callbackUri)));
  vscode.window.showInformationMessage(
    'Pulse sign-in opened in your browser. Return to VS Code when it completes.'
  );
}

async function handleAuthCallback(context, uri) {
  const params = new URLSearchParams(uri.query);
  const appToken = params.get('token') || params.get('access_token');
  const state = params.get('state') || '';
  const expectedState = (await context.globalState.get(SSO_STATE_KEY)) || '';

  await context.globalState.update(SSO_STATE_KEY, undefined);

  if (!expectedState || state !== expectedState) {
    vscode.window.showErrorMessage(
      'Pulse sign-in could not be verified. Please run Pulse: Connect again.'
    );
    return;
  }

  if (!appToken) {
    vscode.window.showErrorMessage('Pulse sign-in completed without an access token.');
    return;
  }

  try {
    await exchangeAppTokenForEditorToken(context, appToken);
    vscode.window.showInformationMessage('Pulse editor connection saved.');

    const shouldExportCli = Boolean(await context.globalState.get(EXPORT_CLI_AFTER_CONNECT_KEY));
    await context.globalState.update(EXPORT_CLI_AFTER_CONNECT_KEY, false);
    if (shouldExportCli) {
      await exportCliToken(context, { skipConnect: true });
    }

    const shouldLoad = Boolean(await context.globalState.get(LOAD_AFTER_CONNECT_KEY));
    await context.globalState.update(LOAD_AFTER_CONNECT_KEY, false);
    if (shouldLoad) {
      await loadReviewComments(context);
    }
  } catch (error) {
    await context.secrets.delete(TOKEN_SECRET);
    vscode.window.showErrorMessage(error?.message || 'Pulse sign-in failed.');
  }
}

function clearRendered() {
  if (!runtime) return;
  runtime.diagnostics.clear();
  runtime.threads.forEach((thread) => thread.dispose());
  runtime.threads = [];
  runtime.payload = null;
  runtime.comments = [];
  runtime.status.text = 'Pulse';
  runtime.status.tooltip = 'Pulse review comments';
}

async function renderComments(payload) {
  if (!runtime) return;
  clearRendered();
  runtime.payload = payload || null;
  runtime.comments = Array.isArray(payload?.comments) ? payload.comments : [];

  const diagnosticsByUri = new Map();
  for (const comment of runtime.comments) {
    const uri = commentUri(comment.path);
    if (!uri) continue;

    const range = commentRange(comment);
    const diagnostic = new vscode.Diagnostic(
      range,
      comment.message || 'Pulse review finding',
      severityOf(comment.severity)
    );
    diagnostic.source = 'Pulse';
    diagnostic.code = comment.id || comment.finding_id;
    diagnostic.relatedInformation = [];

    const key = uri.toString();
    const diagnostics = diagnosticsByUri.get(key) || { uri, diagnostics: [] };
    diagnostics.diagnostics.push(diagnostic);
    diagnosticsByUri.set(key, diagnostics);

    const body = new vscode.MarkdownString(comment.message || 'Pulse review finding');
    body.supportThemeIcons = true;
    const thread = runtime.commentsController.createCommentThread(uri, range, [
      {
        body,
        mode: vscode.CommentMode.Preview,
        author: { name: `Pulse ${comment.severity || 'finding'}` },
      },
    ]);
    thread.label = comment.finding_id || comment.id || 'Pulse finding';
    thread.contextValue = 'azironPulseFinding';
    runtime.threads.push(thread);
  }

  diagnosticsByUri.forEach(({ uri, diagnostics }) => runtime.diagnostics.set(uri, diagnostics));
  runtime.status.text = `Pulse: ${runtime.comments.length}`;
  runtime.status.tooltip = `${runtime.comments.length} Pulse review comment(s) loaded`;
  runtime.status.show();

  const { head } = await discoverGitContext();
  if (payload?.head_sha && head && payload.head_sha !== head) {
    vscode.window.showWarningMessage('Pulse comments loaded, but the workspace HEAD SHA differs.');
  }
}

function normalizeReviewList(payload) {
  if (Array.isArray(payload?.comments)) return [payload];
  if (Array.isArray(payload?.reviews)) return payload.reviews;
  if (Array.isArray(payload)) return payload;
  return [];
}

function reviewPickLabel(review) {
  const status = String(review?.review_status || '').toLowerCase();
  const marker = REVIEW_LOOKUP_STATES.has(status) ? 'ready' : status || 'review';
  return `PR #${review?.pr_number || review?.session_id || 'unknown'} · ${marker}`;
}

function reviewPickDescription(review) {
  return [review?.branch_name || review?.head_ref, compactSha(review?.head_sha)]
    .filter(Boolean)
    .join(' · ');
}

function reviewRepo(review) {
  return firstString(
    review?.repo_full_name,
    review?.repository,
    review?.repo,
    review?.metadata?.repo_full_name,
    review?.evidence_refs?.repo_full_name,
    review?.output?.repo_full_name,
    review?.output?.evidence_refs?.repo_full_name
  );
}

function reviewBranch(review) {
  return firstString(
    review?.branch_name,
    review?.head_ref,
    review?.source_branch,
    review?.metadata?.branch_name,
    review?.metadata?.head_ref,
    review?.evidence_refs?.head_ref,
    review?.output?.branch_name,
    review?.output?.evidence_refs?.head_ref
  );
}

function reviewHeadSha(review) {
  return firstString(
    review?.head_sha,
    review?.commit_sha,
    review?.metadata?.head_sha,
    review?.evidence_refs?.head_sha,
    review?.output?.head_sha,
    review?.output?.evidence_refs?.head_sha
  );
}

function reviewMatchesGitContext(review, gitContext) {
  const repo = normalizeLookupValue(reviewRepo(review));
  const branch = normalizeLookupValue(reviewBranch(review));
  const head = normalizeLookupValue(reviewHeadSha(review));
  const workspaceRepo = normalizeLookupValue(gitContext.repo);
  const workspaceBranch = normalizeLookupValue(gitContext.branch);
  const workspaceHead = normalizeLookupValue(gitContext.head);

  return Boolean(
    repo &&
    branch &&
    head &&
    workspaceRepo &&
    workspaceBranch &&
    workspaceHead &&
    repo === workspaceRepo &&
    branch === workspaceBranch &&
    head === workspaceHead
  );
}

function exactMismatchReason(review, gitContext) {
  const mismatches = [];
  if (normalizeLookupValue(reviewRepo(review)) !== normalizeLookupValue(gitContext.repo)) {
    mismatches.push('repo');
  }
  if (normalizeLookupValue(reviewBranch(review)) !== normalizeLookupValue(gitContext.branch)) {
    mismatches.push('branch');
  }
  if (normalizeLookupValue(reviewHeadSha(review)) !== normalizeLookupValue(gitContext.head)) {
    mismatches.push('HEAD');
  }
  return mismatches.join(', ') || 'unknown context';
}

function reviewTimestamp(review) {
  const raw = firstString(
    review?.completed_at,
    review?.posted_at,
    review?.updated_at,
    review?.created_at,
    review?.started_at
  );
  const millis = Date.parse(raw);
  return Number.isFinite(millis) ? millis : 0;
}

function reviewScore(review, gitContext) {
  const reviewHead = normalizeLookupValue(reviewHeadSha(review));
  const reviewBranchName = normalizeLookupValue(reviewBranch(review));
  const workspaceHead = normalizeLookupValue(gitContext.head);
  const workspaceBranch = normalizeLookupValue(gitContext.branch);
  const status = normalizeLookupValue(review?.review_status || review?.status);

  let score = 0;
  if (workspaceHead && reviewHead === workspaceHead) score += 1000;
  if (workspaceBranch && reviewBranchName === workspaceBranch) score += 500;
  if (REVIEW_LOOKUP_STATES.has(status)) score += 100;
  if (Array.isArray(review?.comments)) score += 10;
  return score;
}

function selectBestReview(reviews, gitContext) {
  return [...reviews]
    .map((review) => ({
      review,
      score: reviewScore(review, gitContext),
      timestamp: reviewTimestamp(review),
    }))
    .sort((a, b) => b.score - a.score || b.timestamp - a.timestamp)[0]?.review;
}

function buildReviewLookupPath(gitContext, options = {}) {
  const params = new URLSearchParams({ repo_full_name: gitContext.repo });
  params.set('match_mode', 'exact');
  if (gitContext.branch) {
    params.set('branch_name', gitContext.branch);
    params.set('head_ref', gitContext.branch);
  }
  if (options.includeHead !== false && gitContext.head) {
    params.set('head_sha', gitContext.head);
  }
  return `/api/v1/pulse/editor/reviews?${params.toString()}`;
}

async function fetchMatchingReviews(context, gitContext) {
  const exactPayload = await pulseFetch(context, buildReviewLookupPath(gitContext));
  if (!exactPayload) return null;

  return {
    payload: exactPayload,
    reviews: normalizeReviewList(exactPayload).filter((review) =>
      reviewMatchesGitContext(review, gitContext)
    ),
    rawReviews: normalizeReviewList(exactPayload),
    matchedBy: 'exact',
  };
}

async function renderIfExactWorkspaceMatch(payload) {
  const gitContext = await discoverGitContext();
  if (payload && !reviewMatchesGitContext(payload, gitContext)) {
    clearRendered();
    vscode.window.showWarningMessage(
      `Pulse review not loaded because it does not match this workspace (${exactMismatchReason(
        payload,
        gitContext
      )}).`
    );
    return false;
  }
  await renderComments(payload);
  return true;
}

async function loadReviewComments(context, sessionId) {
  if (sessionId) {
    const payload = await pulseFetch(
      context,
      `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/editor-comments`
    );
    if (!payload) return;
    await renderIfExactWorkspaceMatch(payload);
    return;
  }

  const gitContext = await discoverGitContext();
  if (!gitContext.repo || (!gitContext.branch && !gitContext.head)) {
    clearRendered();
    vscode.window.showWarningMessage(
      'Pulse could not discover the workspace repo and branch. Open a GitHub repo workspace or use Pulse: Select Session.'
    );
    return;
  }

  const result = await fetchMatchingReviews(context, gitContext);
  if (!result) return;
  const reviews = result.reviews;

  if (!reviews.length) {
    clearRendered();
    const branchText = gitContext.branch ? ` on ${gitContext.branch}` : '';
    const headText = gitContext.head ? ` (${compactSha(gitContext.head)})` : '';
    const rawCount = result.rawReviews?.length || 0;
    const message =
      rawCount > 0
        ? `Pulse returned ${rawCount} review${rawCount === 1 ? '' : 's'}, but none matched ${gitContext.repo}${branchText}${headText}.`
        : `No Pulse PR review found for ${gitContext.repo}${branchText}${headText}.`;
    vscode.window.showInformationMessage(message);
    return;
  }

  const selected = selectBestReview(reviews, gitContext);
  if (!selected) return;

  if (reviews.length > 1) {
    const label = reviewPickLabel(selected);
    const description = reviewPickDescription(selected);
    vscode.window.showInformationMessage(
      `Pulse auto-selected ${label}${description ? ` (${description})` : ''}.`
    );
  }

  if (Array.isArray(selected?.comments)) {
    await renderIfExactWorkspaceMatch(selected);
  } else if (selected?.session_id) {
    await loadReviewComments(context, selected.session_id);
  }
}

async function openFinding(commentLike) {
  const comment = findComment(commentLike);
  if (!comment) return;
  const uri = commentUri(comment.path);
  if (uri) {
    const document = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(document);
    const range = commentRange(comment);
    editor.selection = new vscode.Selection(range.start, range.start);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
  }
  if (comment.pulse_url) {
    await vscode.env.openExternal(vscode.Uri.parse(comment.pulse_url));
  }
}

function findComment(commentLike) {
  const id = commentLike?.findingId || commentLike?.finding_id || commentLike?.id;
  if (!id) return null;
  return runtime?.comments.find((item) => item.finding_id === id || item.id === id) || null;
}

async function generateFix(context, commentLike) {
  const comment = findComment(commentLike);
  const sessionId = runtime?.payload?.session_id;
  if (!comment?.finding_id || !sessionId) return;
  await pulseFetch(
    context,
    `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/findings/${encodeURIComponent(
      comment.finding_id
    )}/fix`,
    {
      method: 'POST',
      body: JSON.stringify({ provision_pod: true, auto_approve: true }),
    }
  );
  vscode.window.showInformationMessage('Pulse fix session started.');
}

async function runSafely(task) {
  try {
    await task();
  } catch (error) {
    vscode.window.showErrorMessage(error?.message || 'Pulse command failed.');
  }
}

function registerCodeActions() {
  return vscode.languages.registerCodeActionsProvider(
    { scheme: 'file' },
    {
      provideCodeActions(document, range, activeContext) {
        const actions = [];
        const pulseDiagnostics = activeContext.diagnostics.filter(
          (item) => item.source === 'Pulse'
        );
        for (const diagnostic of pulseDiagnostics) {
          const comment = findComment({ id: diagnostic.code });
          if (!comment) continue;
          actions.push({
            title: 'Pulse: Open Finding in Pulse',
            kind: vscode.CodeActionKind.QuickFix,
            diagnostics: [diagnostic],
            command: {
              command: 'azironPulse.openFinding',
              title: 'Pulse: Open Finding in Pulse',
              arguments: [comment],
            },
          });
          if (comment.fix_mode === 'fix_session' || comment.fix_mode === 'suggestion') {
            actions.push({
              title: 'Pulse: Generate Fix',
              kind: vscode.CodeActionKind.QuickFix,
              diagnostics: [diagnostic],
              command: {
                command: 'azironPulse.generateFix',
                title: 'Pulse: Generate Fix',
                arguments: [comment],
              },
            });
          }
        }
        return actions;
      },
    },
    { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }
  );
}

function activate(context) {
  runtime = {
    diagnostics: vscode.languages.createDiagnosticCollection('Pulse'),
    commentsController: vscode.comments.createCommentController(
      'azironPulseReview',
      'Aziron Pulse Review'
    ),
    status: vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, STATUS_PRIORITY),
    threads: [],
    comments: [],
    payload: null,
  };
  runtime.status.text = 'Pulse';
  runtime.status.command = 'azironPulse.loadReviewComments';
  runtime.status.show();

  context.subscriptions.push(
    runtime.diagnostics,
    runtime.commentsController,
    runtime.status,
    vscode.commands.registerCommand('azironPulse.connect', () =>
      runSafely(() => connect(context, { loadAfterConnect: true }))
    ),
    vscode.commands.registerCommand('azironPulse.exportCliToken', () =>
      runSafely(() => exportCliToken(context))
    ),
    vscode.commands.registerCommand('azironPulse.loadReviewComments', (sessionId) =>
      runSafely(() => loadReviewComments(context, sessionId))
    ),
    vscode.commands.registerCommand('azironPulse.selectSession', async () => {
      const sessionId = await vscode.window.showInputBox({
        title: 'Pulse session ID',
        prompt: 'Paste a Pulse PR-review session ID.',
        ignoreFocusOut: true,
      });
      if (sessionId) await runSafely(() => loadReviewComments(context, sessionId));
    }),
    vscode.commands.registerCommand('azironPulse.openFinding', openFinding),
    vscode.commands.registerCommand('azironPulse.generateFix', (comment) =>
      runSafely(() => generateFix(context, comment))
    ),
    vscode.commands.registerCommand('azironPulse.clearComments', clearRendered),
    vscode.commands.registerCommand('azironPulse.setReviewComments', renderComments),
    vscode.window.registerUriHandler({
      async handleUri(uri) {
        if (isAuthCallbackUri(uri)) {
          await handleAuthCallback(context, uri);
          return;
        }
        const params = new URLSearchParams(uri.query);
        const sessionId = params.get('sessionId');
        const findingId = params.get('findingId');
        if (sessionId && runtime?.payload?.session_id !== sessionId) {
          await loadReviewComments(context, sessionId);
        }
        if (findingId) await openFinding({ findingId });
      },
    }),
    registerCodeActions()
  );
}

function deactivate() {
  clearRendered();
  runtime = null;
}

module.exports = {
  activate,
  deactivate,
  __test: {
    buildReviewLookupPath,
    buildCliTokenPayload,
    EDITOR_TOKEN_SCOPES,
    exactMismatchReason,
    reviewBranch,
    reviewHeadSha,
    reviewMatchesGitContext,
    reviewRepo,
    selectBestReview,
  },
};
