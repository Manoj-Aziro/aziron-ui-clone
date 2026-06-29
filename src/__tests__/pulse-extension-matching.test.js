import Module from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const extensionPath = resolve(__dirname, '../../extensions/aziron-pulse-review/src/extension.js');
const originalLoad = Module._load;

beforeAll(() => {
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'vscode') {
      return {
        DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
        CommentMode: { Preview: 0 },
        StatusBarAlignment: { Left: 1 },
        CodeActionKind: { QuickFix: 'quickfix' },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
});

afterAll(() => {
  Module._load = originalLoad;
  delete require.cache[extensionPath];
});

const gitContext = {
  repo: 'MsysTechnologiesllc/aziron-ui',
  branch: 'pr-review-screen',
  head: '87ddf12d700056c14bd584c7de20b96a4d433370',
};

function helpers() {
  return require(extensionPath).__test;
}

describe('Pulse extension exact review matching', () => {
  it('requests the local-review scope for exported pre-commit tokens', () => {
    expect(helpers().EDITOR_TOKEN_SCOPES).toContain('pulse:local-review:create');
  });

  it('builds a repo-local CLI token payload without dropping workspace context', () => {
    const { buildCliTokenPayload } = helpers();
    const payload = buildCliTokenPayload({
      token: 'editor-token',
      baseUrl: 'https://stg01.aziro.com/',
      gitContext,
      createdAt: new Date('2026-06-29T00:00:00.000Z'),
    });

    expect(payload).toMatchObject({
      access_token: 'editor-token',
      token_type: 'Bearer',
      base_url: 'https://stg01.aziro.com',
      created_at: '2026-06-29T00:00:00.000Z',
      repo_full_name: gitContext.repo,
      branch_name: gitContext.branch,
      head_sha: gitContext.head,
    });
    expect(payload.scopes).toContain('pulse:local-review:create');
  });

  it('builds exact repo branch HEAD lookup params', () => {
    const path = helpers().buildReviewLookupPath(gitContext);
    const url = new URL(`https://pulse.test${path}`);

    expect(url.pathname).toBe('/api/v1/pulse/editor/reviews');
    expect(url.searchParams.get('repo_full_name')).toBe(gitContext.repo);
    expect(url.searchParams.get('branch_name')).toBe(gitContext.branch);
    expect(url.searchParams.get('head_ref')).toBe(gitContext.branch);
    expect(url.searchParams.get('head_sha')).toBe(gitContext.head);
    expect(url.searchParams.get('match_mode')).toBe('exact');
  });

  it('accepts only exact repo branch and head matches', () => {
    const { reviewMatchesGitContext } = helpers();

    expect(
      reviewMatchesGitContext(
        {
          repo_full_name: gitContext.repo,
          branch_name: gitContext.branch,
          head_sha: gitContext.head,
        },
        gitContext
      )
    ).toBe(true);

    expect(
      reviewMatchesGitContext(
        {
          repo_full_name: gitContext.repo,
          branch_name: 'different-pr',
          head_sha: gitContext.head,
        },
        gitContext
      )
    ).toBe(false);

    expect(
      reviewMatchesGitContext(
        {
          repo_full_name: gitContext.repo,
          branch_name: gitContext.branch,
          head_sha: 'stale',
        },
        gitContext
      )
    ).toBe(false);
  });

  it('rejects review payloads missing branch identity', () => {
    const { exactMismatchReason, reviewMatchesGitContext } = helpers();
    const review = {
      repo_full_name: gitContext.repo,
      head_sha: gitContext.head,
    };

    expect(reviewMatchesGitContext(review, gitContext)).toBe(false);
    expect(exactMismatchReason(review, gitContext)).toContain('branch');
  });
});
