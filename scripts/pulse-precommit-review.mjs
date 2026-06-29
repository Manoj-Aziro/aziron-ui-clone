#!/usr/bin/env node
/* global console, process, setTimeout */

import { execFile as execFileCallback } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);

export const DEFAULT_BASE_URL = 'https://stg01.aziro.com';
export const DEFAULT_TIMEOUT_MS = 120000;
export const DEFAULT_POLL_INTERVAL_MS = 2000;
export const CLI_TOKEN_FILE_RELATIVE = path.join('aziron-pulse', 'editor-token.json');
export const LATEST_LOCAL_REVIEW_FILE_RELATIVE = path.join(
  'aziron-pulse',
  'latest-local-review.json'
);
export const TERMINAL_SUCCESS = new Set([
  'completed',
  'complete',
  'posted',
  'succeeded',
  'success',
]);
export const TERMINAL_FAILURE = new Set(['failed', 'error', 'cancelled', 'canceled']);
export const BLOCKING_SEVERITIES = new Set(['critical', 'error']);
export const LOCAL_REVIEW_SCOPE = 'pulse:local-review:create';

function normalizeBaseUrl(value) {
  return String(value || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function normalizeRemoteRepo(remote = '') {
  const clean = String(remote)
    .trim()
    .replace(/\.git$/, '');
  const match = clean.match(/github\.com[:/](.+\/.+)$/i);
  return match?.[1] || '';
}

function normalizeStatus(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function formatFinding(finding) {
  const severity = String(finding?.severity || 'note').toLowerCase();
  const path = finding?.path || finding?.file || 'unknown';
  const line = finding?.line || finding?.start_line || 1;
  const message = finding?.message || finding?.body || finding?.title || 'Pulse review finding';
  return `${severity} ${path}:${line} ${message}`;
}

function parseNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function isTruthyFlag(value) {
  return ['1', 'true', 'yes', 'on'].includes(
    String(value || '')
      .trim()
      .toLowerCase()
  );
}

function isAuthError(error) {
  return error?.status === 401 || error?.status === 403;
}

async function defaultGit(args, options = {}) {
  const { stdout } = await execFile('git', args, options);
  return stdout.trimEnd();
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson({ baseUrl, path, token, fetchImpl, method = 'GET', body }) {
  const response = await fetchImpl(`${baseUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text };
    }
  }
  if (!response.ok) {
    const message =
      payload?.error || payload?.message || `Pulse request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function getGitContext({ git = defaultGit, cwd = process.cwd() } = {}) {
  const [remote, branch, head] = await Promise.all([
    git(['config', '--get', 'remote.origin.url'], { cwd }).catch(() => ''),
    git(['branch', '--show-current'], { cwd }).catch(() => ''),
    git(['rev-parse', 'HEAD'], { cwd }).catch(() => ''),
  ]);
  return {
    repoFullName: normalizeRemoteRepo(remote),
    branchName: String(branch || '').trim(),
    headSha: String(head || '').trim(),
  };
}

export async function getStagedSnapshot({ git = defaultGit, cwd = process.cwd() } = {}) {
  const [diffUnified, names] = await Promise.all([
    git(['diff', '--cached', '--binary', '--no-ext-diff'], { cwd }),
    git(['diff', '--cached', '--name-only', '--no-ext-diff'], { cwd }),
  ]);
  const stagedFiles = String(names || '')
    .split('\n')
    .map((name) => name.trim())
    .filter(Boolean);
  return { diffUnified, stagedFiles };
}

export function normalizeComments(payload) {
  if (Array.isArray(payload?.comments)) return payload.comments;
  if (Array.isArray(payload?.findings?.comments)) return payload.findings.comments;
  if (Array.isArray(payload?.output?.findings?.comments)) return payload.output.findings.comments;
  return [];
}

export function isBlockingFinding(finding) {
  const severity = normalizeStatus(finding?.severity);
  const confidence = normalizeStatus(finding?.confidence);
  return BLOCKING_SEVERITIES.has(severity) && confidence === 'high';
}

export function isTerminalReview(payload) {
  const status = normalizeStatus(payload?.review_status || payload?.status);
  return TERMINAL_SUCCESS.has(status) || TERMINAL_FAILURE.has(status);
}

export async function resolveCliTokenPath({ git = defaultGit, cwd = process.cwd() } = {}) {
  return resolvePulseGitStatePath(CLI_TOKEN_FILE_RELATIVE, { git, cwd });
}

export async function resolveLatestLocalReviewPath({ git = defaultGit, cwd = process.cwd() } = {}) {
  return resolvePulseGitStatePath(LATEST_LOCAL_REVIEW_FILE_RELATIVE, { git, cwd });
}

async function resolvePulseGitStatePath(
  relativePath,
  { git = defaultGit, cwd = process.cwd() } = {}
) {
  const gitDir = await git(['rev-parse', '--git-dir'], { cwd }).catch(() => '');
  if (!gitDir) return '';
  const absoluteGitDir = path.isAbsolute(gitDir) ? gitDir : path.resolve(cwd, gitDir);
  return path.join(absoluteGitDir, relativePath);
}

export async function loadPulseCliAuth({
  env = process.env,
  cwd = process.cwd(),
  git = defaultGit,
  logger = console,
  readFile = fs.readFile,
} = {}) {
  const envToken = String(env.PULSE_EDITOR_TOKEN || '').trim();
  if (envToken) {
    return {
      token: envToken,
      baseUrl: normalizeBaseUrl(env.PULSE_BASE_URL),
      source: 'PULSE_EDITOR_TOKEN',
    };
  }

  const tokenPath = await resolveCliTokenPath({ git, cwd });
  if (!tokenPath) {
    return {
      token: '',
      baseUrl: normalizeBaseUrl(env.PULSE_BASE_URL),
      source: '',
    };
  }

  try {
    const raw = await readFile(tokenPath, 'utf8');
    const payload = JSON.parse(raw);
    const token = String(
      payload?.access_token || payload?.token || payload?.editor_token || ''
    ).trim();
    const fileBaseUrl = payload?.base_url || payload?.baseUrl;
    return {
      token,
      baseUrl: normalizeBaseUrl(env.PULSE_BASE_URL || fileBaseUrl),
      source: tokenPath,
      scopes: Array.isArray(payload?.scopes) ? payload.scopes : null,
    };
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      logger.warn(
        `Pulse: could not read local CLI token (${error.message}); continuing without token.`
      );
    }
    return {
      token: '',
      baseUrl: normalizeBaseUrl(env.PULSE_BASE_URL),
      source: '',
    };
  }
}

async function pollReview({
  baseUrl,
  token,
  sessionId,
  fetchImpl,
  logger,
  timeoutMs,
  pollIntervalMs,
  sleepImpl,
}) {
  const startedAt = Date.now();
  let lastPayload = null;
  while (Date.now() - startedAt <= timeoutMs) {
    lastPayload = await requestJson({
      baseUrl,
      path: `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/editor-comments`,
      token,
      fetchImpl,
    });
    if (isTerminalReview(lastPayload) || normalizeComments(lastPayload).length > 0) {
      return lastPayload;
    }
    await sleepImpl(pollIntervalMs);
  }
  logger.warn(
    `Pulse: local review timed out after ${Math.round(timeoutMs / 1000)}s; allowing commit.`
  );
  return lastPayload || { session_id: sessionId, review_status: 'timeout', comments: [] };
}

function buildEditorReviewPayload({ review, comments, gitContext }) {
  const sessionId = review?.session_id || review?.id || '';
  return {
    session_id: sessionId,
    id: sessionId,
    repo_full_name: review?.repo_full_name || gitContext.repoFullName,
    branch_name: review?.branch_name || gitContext.branchName,
    base_sha: review?.base_sha || gitContext.headSha,
    head_sha: review?.head_sha || gitContext.headSha,
    pr_number: review?.pr_number || null,
    review_status: review?.review_status || review?.status || 'completed',
    source: review?.source || 'pre_commit',
    pulse_url: review?.pulse_url || review?.url || '',
    github_url: review?.github_url || '',
    created_at: review?.created_at || new Date().toISOString(),
    updated_at: review?.updated_at || review?.completed_at || '',
    comments,
  };
}

async function writeLatestLocalReview({ git, cwd, review, comments, gitContext, logger }) {
  const reviewPath = await resolveLatestLocalReviewPath({ git, cwd });
  if (!reviewPath) return;

  const payload = buildEditorReviewPayload({ review, comments, gitContext });
  const tmpPath = `${reviewPath}.${process.pid}.tmp`;
  try {
    await fs.mkdir(path.dirname(reviewPath), { recursive: true });
    await fs.writeFile(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(tmpPath, reviewPath);
    await fs.chmod(reviewPath, 0o600).catch(() => {});
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => {});
    logger.warn(`Pulse: could not write latest local review (${error.message}).`);
  }
}

async function removeLatestLocalReview({ git, cwd }) {
  const reviewPath = await resolveLatestLocalReviewPath({ git, cwd });
  if (!reviewPath) return;
  await fs.rm(reviewPath, { force: true }).catch(() => {});
}

async function writeSkippedLocalReview({
  git,
  cwd,
  logger,
  gitContext = null,
  reason = 'skipped',
}) {
  const resolvedGitContext = gitContext || (await getGitContext({ git, cwd }).catch(() => null));
  if (
    !resolvedGitContext?.repoFullName ||
    !resolvedGitContext?.branchName ||
    !resolvedGitContext?.headSha
  ) {
    await removeLatestLocalReview({ git, cwd });
    return;
  }

  await writeLatestLocalReview({
    git,
    cwd,
    logger,
    gitContext: resolvedGitContext,
    comments: [],
    review: {
      session_id: '',
      review_status: 'skipped',
      source: 'pre_commit',
      updated_at: new Date().toISOString(),
      skip_reason: reason,
    },
  });
}

export async function runPulsePrecommitReview({
  env = process.env,
  cwd = process.cwd(),
  git = defaultGit,
  fetchImpl = globalThis.fetch,
  logger = console,
  sleepImpl = sleep,
  readFile = fs.readFile,
} = {}) {
  if (env.PULSE_PRECOMMIT === '0') {
    logger.log('Pulse: pre-commit review skipped by PULSE_PRECOMMIT=0.');
    return 0;
  }

  const { diffUnified, stagedFiles } = await getStagedSnapshot({ git, cwd });
  if (!diffUnified.trim() || stagedFiles.length === 0) {
    await writeSkippedLocalReview({ git, cwd, logger, reason: 'no_staged_changes' });
    logger.log('Pulse: no staged changes to review.');
    return 0;
  }

  if (typeof fetchImpl !== 'function') {
    await writeSkippedLocalReview({ git, cwd, logger, reason: 'fetch_unavailable' });
    logger.warn('Pulse: fetch is unavailable in this Node runtime; allowing commit.');
    return 0;
  }

  const requireToken = isTruthyFlag(env.PULSE_PRECOMMIT_REQUIRE_TOKEN);
  const auth = await loadPulseCliAuth({ env, cwd, git, logger, readFile });
  const token = auth.token;
  if (!token) {
    const message =
      'Pulse: no editor token found. Run "Pulse: Export CLI Token" in VS Code/Cursor or set PULSE_EDITOR_TOKEN.';
    if (requireToken) {
      await writeSkippedLocalReview({ git, cwd, logger, reason: 'missing_token' });
      logger.error(`${message} Blocking commit because PULSE_PRECOMMIT_REQUIRE_TOKEN=1.`);
      return 1;
    }
    await writeSkippedLocalReview({ git, cwd, logger, reason: 'missing_token' });
    logger.warn(`${message} Allowing commit without Pulse review.`);
    return 0;
  }
  if (
    Array.isArray(auth.scopes) &&
    auth.scopes.length > 0 &&
    !auth.scopes.includes(LOCAL_REVIEW_SCOPE)
  ) {
    const message = `Pulse: local CLI token does not include ${LOCAL_REVIEW_SCOPE}. Re-run Pulse: Connect after stg01 supports local-review editor tokens, or set PULSE_EDITOR_TOKEN with that scope.`;
    if (requireToken) {
      await writeSkippedLocalReview({ git, cwd, logger, reason: 'missing_local_review_scope' });
      logger.error(`${message} Blocking commit because PULSE_PRECOMMIT_REQUIRE_TOKEN=1.`);
      return 1;
    }
    await writeSkippedLocalReview({ git, cwd, logger, reason: 'missing_local_review_scope' });
    logger.warn(`${message} Allowing commit without Pulse review.`);
    return 0;
  }

  const gitContext = await getGitContext({ git, cwd });
  if (!gitContext.repoFullName || !gitContext.branchName || !gitContext.headSha) {
    await writeSkippedLocalReview({ git, cwd, logger, gitContext, reason: 'missing_git_context' });
    logger.warn('Pulse: could not discover repo, branch, or HEAD; allowing commit.');
    return 0;
  }

  const baseUrl = auth.baseUrl;
  const timeoutMs = parseNumber(env.PULSE_PRECOMMIT_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const pollIntervalMs = parseNumber(env.PULSE_PRECOMMIT_POLL_MS, DEFAULT_POLL_INTERVAL_MS);
  const requestBody = {
    repo_full_name: gitContext.repoFullName,
    branch_name: gitContext.branchName,
    base_sha: gitContext.headSha,
    head_sha: gitContext.headSha,
    staged_files: stagedFiles,
    diff_unified: diffUnified,
    source: 'pre_commit',
    client_version: 'aziron-ui-pulse-precommit/1',
  };

  let review;
  try {
    review = await requestJson({
      baseUrl,
      path: '/api/v1/pulse/sessions/local-review',
      token,
      fetchImpl,
      method: 'POST',
      body: requestBody,
    });
    const sessionId = review?.session_id || review?.id;
    if (sessionId && !isTerminalReview(review) && normalizeComments(review).length === 0) {
      review = await pollReview({
        baseUrl,
        token,
        sessionId,
        fetchImpl,
        logger,
        timeoutMs,
        pollIntervalMs,
        sleepImpl,
      });
    }
  } catch (error) {
    if (requireToken && isAuthError(error)) {
      await writeSkippedLocalReview({
        git,
        cwd,
        logger,
        gitContext,
        reason: 'local_review_auth_failed',
      });
      logger.error(
        `Pulse: local review auth failed (${error.message}). Blocking commit because PULSE_PRECOMMIT_REQUIRE_TOKEN=1.`
      );
      return 1;
    }
    await writeSkippedLocalReview({
      git,
      cwd,
      logger,
      gitContext,
      reason: 'local_review_unavailable',
    });
    logger.warn(`Pulse: local review unavailable (${error.message}); allowing commit.`);
    return 0;
  }

  const comments = normalizeComments(review);
  await writeLatestLocalReview({ git, cwd, review, comments, gitContext, logger });
  const sessionUrl = review?.pulse_url || review?.url || '';
  logger.log(`Pulse review: ${comments.length} finding${comments.length === 1 ? '' : 's'}`);
  if (sessionUrl) logger.log(`Pulse session: ${sessionUrl}`);
  comments.forEach((comment) => logger.log(formatFinding(comment)));

  const blockingFindings = comments.filter(isBlockingFinding);
  if (blockingFindings.length > 0) {
    logger.error(
      `Pulse: blocking commit due to ${blockingFindings.length} high-confidence error/critical finding${blockingFindings.length === 1 ? '' : 's'}.`
    );
    return 1;
  }

  logger.log('Pulse: no blocking findings.');
  return 0;
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isCli) {
  runPulsePrecommitReview()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.warn(
        `Pulse: pre-commit review failed unexpectedly (${error.message}); allowing commit.`
      );
      process.exitCode = 0;
    });
}
