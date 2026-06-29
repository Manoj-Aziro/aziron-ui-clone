import { describe, expect, it, vi } from 'vitest';

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  CLI_TOKEN_FILE_RELATIVE,
  isBlockingFinding,
  loadPulseCliAuth,
  runPulsePrecommitReview,
} from '../../scripts/pulse-precommit-review.mjs';

const makeLogger = () => ({
  log: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const makeGit = ({ diff = '', files = '', remote, branch, head, gitDir } = {}) =>
  vi.fn(async (args) => {
    const key = args.join(' ');
    if (key === 'diff --cached --binary --no-ext-diff') return diff;
    if (key === 'diff --cached --name-only --no-ext-diff') return files;
    if (key === 'config --get remote.origin.url') {
      return remote || 'https://github.com/MsysTechnologiesllc/aziron-ui.git';
    }
    if (key === 'branch --show-current') return branch || 'feature/pulse';
    if (key === 'rev-parse HEAD') return head || 'abc123';
    if (key === 'rev-parse --git-dir') return gitDir || '.git';
    throw new Error(`unexpected git args: ${key}`);
  });

const okResponse = (payload) => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(payload),
});

describe('pulse-precommit-review', () => {
  it('skips when disabled by environment', async () => {
    const logger = makeLogger();
    const code = await runPulsePrecommitReview({
      env: { PULSE_PRECOMMIT: '0' },
      git: makeGit({ diff: '+x', files: 'a.js' }),
      fetchImpl: vi.fn(),
      logger,
    });

    expect(code).toBe(0);
    expect(logger.log).toHaveBeenCalledWith(
      'Pulse: pre-commit review skipped by PULSE_PRECOMMIT=0.'
    );
  });

  it('skips cleanly when there are no staged changes', async () => {
    const logger = makeLogger();
    const code = await runPulsePrecommitReview({
      env: {},
      git: makeGit(),
      fetchImpl: vi.fn(),
      logger,
    });

    expect(code).toBe(0);
    expect(logger.log).toHaveBeenCalledWith('Pulse: no staged changes to review.');
  });

  it('warns and allows commit when token is missing', async () => {
    const logger = makeLogger();
    const code = await runPulsePrecommitReview({
      env: {},
      git: makeGit({ diff: 'diff --git a/a.js b/a.js\n+x', files: 'a.js' }),
      fetchImpl: vi.fn(),
      logger,
    });

    expect(code).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith(
      'Pulse: no editor token found. Run "Pulse: Export CLI Token" in VS Code/Cursor or set PULSE_EDITOR_TOKEN. Allowing commit without Pulse review.'
    );
  });

  it('can require a local token before allowing commit', async () => {
    const logger = makeLogger();
    const code = await runPulsePrecommitReview({
      env: { PULSE_PRECOMMIT_REQUIRE_TOKEN: '1' },
      git: makeGit({ diff: 'diff --git a/a.js b/a.js\n+x', files: 'a.js' }),
      fetchImpl: vi.fn(),
      logger,
    });

    expect(code).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Pulse: no editor token found. Run "Pulse: Export CLI Token" in VS Code/Cursor or set PULSE_EDITOR_TOKEN. Blocking commit because PULSE_PRECOMMIT_REQUIRE_TOKEN=1.'
    );
  });

  it('loads auth from the repo-local exported token file', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'pulse-token-test-'));
    const tokenPath = path.join(tempRoot, '.git', CLI_TOKEN_FILE_RELATIVE);
    await fs.mkdir(path.dirname(tokenPath), { recursive: true });
    await fs.writeFile(
      tokenPath,
      JSON.stringify({ access_token: 'file-token', base_url: 'https://pulse.file/' })
    );

    const auth = await loadPulseCliAuth({
      env: {},
      cwd: tempRoot,
      git: makeGit({ gitDir: path.join(tempRoot, '.git') }),
      logger: makeLogger(),
    });

    expect(auth.token).toBe('file-token');
    expect(auth.baseUrl).toBe('https://pulse.file');
    expect(auth.source).toBe(tokenPath);
  });

  it('uses repo-local token file for pre-commit review when env token is absent', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'pulse-review-test-'));
    const tokenPath = path.join(tempRoot, '.git', CLI_TOKEN_FILE_RELATIVE);
    await fs.mkdir(path.dirname(tokenPath), { recursive: true });
    await fs.writeFile(
      tokenPath,
      JSON.stringify({ access_token: 'file-token', base_url: 'https://pulse.file/' })
    );

    const logger = makeLogger();
    const fetchImpl = vi.fn(async () =>
      okResponse({
        session_id: 's1',
        review_status: 'completed',
        comments: [],
      })
    );

    const code = await runPulsePrecommitReview({
      env: {},
      cwd: tempRoot,
      git: makeGit({
        diff: 'diff --git a/a.js b/a.js\n+x',
        files: 'a.js',
        gitDir: path.join(tempRoot, '.git'),
      }),
      fetchImpl,
      logger,
    });

    expect(code).toBe(0);
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://pulse.file/api/v1/pulse/sessions/local-review');
    expect(options.headers.Authorization).toBe('Bearer file-token');
  });

  it('sends staged diff context to the local-review endpoint', async () => {
    const logger = makeLogger();
    const fetchImpl = vi.fn(async () =>
      okResponse({
        session_id: 's1',
        review_status: 'completed',
        comments: [],
      })
    );

    const code = await runPulsePrecommitReview({
      env: { PULSE_EDITOR_TOKEN: 'token', PULSE_BASE_URL: 'https://pulse.test/' },
      git: makeGit({
        diff: 'diff --git a/a.js b/a.js\n+x',
        files: 'a.js\nb.js',
        branch: 'feature/local-review',
        head: 'deadbeef',
      }),
      fetchImpl,
      logger,
    });

    expect(code).toBe(0);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://pulse.test/api/v1/pulse/sessions/local-review');
    expect(options.headers.Authorization).toBe('Bearer token');
    expect(JSON.parse(options.body)).toMatchObject({
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      branch_name: 'feature/local-review',
      base_sha: 'deadbeef',
      head_sha: 'deadbeef',
      staged_files: ['a.js', 'b.js'],
      diff_unified: 'diff --git a/a.js b/a.js\n+x',
      source: 'pre_commit',
    });
  });

  it('allows warning findings', async () => {
    const logger = makeLogger();
    const fetchImpl = vi.fn(async () =>
      okResponse({
        review_status: 'completed',
        comments: [
          {
            severity: 'warning',
            confidence: 'high',
            path: 'src/foo.js',
            line: 25,
            message: 'Missing null handling',
          },
        ],
      })
    );

    const code = await runPulsePrecommitReview({
      env: { PULSE_EDITOR_TOKEN: 'token' },
      git: makeGit({ diff: '+x', files: 'src/foo.js' }),
      fetchImpl,
      logger,
    });

    expect(code).toBe(0);
    expect(logger.log).toHaveBeenCalledWith('warning src/foo.js:25 Missing null handling');
    expect(logger.log).toHaveBeenCalledWith('Pulse: no blocking findings.');
  });

  it('blocks high-confidence error findings', async () => {
    const logger = makeLogger();
    const fetchImpl = vi.fn(async () =>
      okResponse({
        review_status: 'completed',
        comments: [
          {
            severity: 'error',
            confidence: 'high',
            path: 'src/bar.js',
            line: 80,
            message: 'Unsafe auth fallback',
          },
        ],
      })
    );

    const code = await runPulsePrecommitReview({
      env: { PULSE_EDITOR_TOKEN: 'token' },
      git: makeGit({ diff: '+x', files: 'src/bar.js' }),
      fetchImpl,
      logger,
    });

    expect(code).toBe(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Pulse: blocking commit due to 1 high-confidence error/critical finding.'
    );
  });

  it('does not block medium-confidence errors', () => {
    expect(isBlockingFinding({ severity: 'error', confidence: 'medium' })).toBe(false);
    expect(isBlockingFinding({ severity: 'critical', confidence: 'high' })).toBe(true);
  });

  it('warns and allows commit when Pulse is unavailable', async () => {
    const logger = makeLogger();
    const code = await runPulsePrecommitReview({
      env: { PULSE_EDITOR_TOKEN: 'token' },
      git: makeGit({ diff: '+x', files: 'src/foo.js' }),
      fetchImpl: vi.fn(async () => {
        throw new Error('network down');
      }),
      logger,
    });

    expect(code).toBe(0);
    expect(logger.warn.mock.calls[0][0]).toContain('Pulse: local review unavailable');
  });
});
