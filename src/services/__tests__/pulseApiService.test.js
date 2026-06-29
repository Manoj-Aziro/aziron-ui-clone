import { describe, expect, it, vi, beforeEach } from 'vitest';

const { authFetchMock, getValidAccessTokenMock, getBackendBaseUrlMock } = vi.hoisted(() => ({
  authFetchMock: vi.fn(),
  getValidAccessTokenMock: vi.fn(),
  getBackendBaseUrlMock: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: authFetchMock,
  getValidAccessToken: getValidAccessTokenMock,
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: getBackendBaseUrlMock,
}));

import {
  pulseApi,
  pulseEventsUrl,
  pulseIndexEventsUrl,
  pulseTestRunEventsUrl,
} from '../pulseApiService';

const okResponse = (payload, { status = 200 } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  text: () => Promise.resolve(payload == null ? '' : JSON.stringify(payload)),
});

const rawResponse = (text, { ok = true, status = 200 } = {}) => ({
  ok,
  status,
  text: () => Promise.resolve(text),
});

describe('pulseApiService - request internals', () => {
  beforeEach(() => {
    authFetchMock.mockReset();
    getValidAccessTokenMock.mockReset();
    getBackendBaseUrlMock.mockReset().mockReturnValue('https://pulse.test/');
  });

  it('builds an absolute URL stripping trailing slashes and sends JSON content-type', async () => {
    authFetchMock.mockResolvedValue(okResponse({ ok: true }));
    await pulseApi.dashboard();
    expect(authFetchMock).toHaveBeenCalledWith(
      'https://pulse.test/api/v1/pulse/dashboard',
      expect.objectContaining({
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      })
    );
  });

  it('parses a JSON body and returns the payload', async () => {
    authFetchMock.mockResolvedValue(okResponse({ items: [1, 2] }));
    await expect(pulseApi.dashboard()).resolves.toEqual({ items: [1, 2] });
  });

  it('returns null when the response body is empty', async () => {
    authFetchMock.mockResolvedValue(okResponse(null));
    await expect(pulseApi.dashboard()).resolves.toBeNull();
  });

  it('wraps non-JSON bodies in an error field', async () => {
    authFetchMock.mockResolvedValue(rawResponse('pulse-service unavailable'));
    await expect(pulseApi.dashboard()).resolves.toEqual({ error: 'pulse-service unavailable' });
  });

  it('throws the payload error message on a non-ok response', async () => {
    authFetchMock.mockResolvedValue(okResponse({ error: 'boom' }, { status: 500 }));
    await expect(pulseApi.dashboard()).rejects.toThrow('boom');
  });

  it('throws a status-based message when no error field is present', async () => {
    authFetchMock.mockResolvedValue(okResponse({}, { status: 503 }));
    await expect(pulseApi.dashboard()).rejects.toThrow('Pulse request failed (503)');
  });

  it('merges custom headers with the default content type', async () => {
    authFetchMock.mockResolvedValue(okResponse({}));
    await pulseApi.createInboxItem({ name: 'x' });
    const opts = authFetchMock.mock.calls[0][1];
    expect(opts.method).toBe('POST');
    expect(opts.body).toBe(JSON.stringify({ name: 'x' }));
    expect(opts.headers['Content-Type']).toBe('application/json');
  });
});

describe('pulseApiService - endpoint mapping', () => {
  beforeEach(() => {
    authFetchMock.mockReset().mockResolvedValue(okResponse({}));
    getBackendBaseUrlMock.mockReset().mockReturnValue('https://pulse.test');
  });

  const urlOf = () => authFetchMock.mock.calls[0][0];
  const optsOf = () => authFetchMock.mock.calls[0][1];

  it('GET inbox with query params', async () => {
    await pulseApi.inbox({ status: 'open', page: 2 });
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/inbox?status=open&page=2');
  });

  it('GET sessions and session detail', async () => {
    await pulseApi.sessions({ q: 'a' });
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/sessions?q=a');
    authFetchMock.mockClear();
    await pulseApi.session('s1');
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/sessions/s1');
  });

  it('session sub-resources', async () => {
    await pulseApi.sessionEvents('s1');
    expect(urlOf()).toContain('/sessions/s1/events');
    authFetchMock.mockClear();
    await pulseApi.prReview('s1');
    expect(urlOf()).toContain('/sessions/s1/pr-review');
    authFetchMock.mockClear();
    await pulseApi.editorComments('s 1');
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/sessions/s%201/editor-comments');
    authFetchMock.mockClear();
    await pulseApi.editorReviews({
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      head_sha: 'abc',
    });
    expect(urlOf()).toBe(
      'https://pulse.test/api/v1/pulse/editor/reviews?repo_full_name=MsysTechnologiesllc%2Faziron-ui&head_sha=abc'
    );
    authFetchMock.mockClear();
    await pulseApi.createEditorToken({ scopes: ['pulse:comments:read'] });
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/editor/token');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().body).toBe(JSON.stringify({ scopes: ['pulse:comments:read'] }));
    authFetchMock.mockClear();
    await pulseApi.resolveEditorComment('s 1', 'c/2');
    expect(urlOf()).toBe(
      'https://pulse.test/api/v1/pulse/sessions/s%201/editor-comments/c%2F2/resolve'
    );
    expect(optsOf().method).toBe('POST');
    authFetchMock.mockClear();
    await pulseApi.rca('s1');
    expect(urlOf()).toContain('/sessions/s1/rca');
    authFetchMock.mockClear();
    await pulseApi.fix('s1');
    expect(urlOf()).toContain('/sessions/s1/fix');
    authFetchMock.mockClear();
    await pulseApi.sessionContext('s1');
    expect(urlOf()).toContain('/sessions/s1/context');
    authFetchMock.mockClear();
    await pulseApi.sessionEvidence('s1');
    expect(urlOf()).toContain('/sessions/s1/evidence');
  });

  it('getChanges with and without base branch', async () => {
    await pulseApi.getChanges('s1');
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/sessions/s1/changes');
    authFetchMock.mockClear();
    await pulseApi.getChanges('s1', 'feature/x y');
    expect(urlOf()).toBe(
      'https://pulse.test/api/v1/pulse/sessions/s1/changes?base=feature%2Fx%20y'
    );
  });

  it('getBranches and getIdeStatus', async () => {
    await pulseApi.getBranches('s1');
    expect(urlOf()).toContain('/sessions/s1/branches');
    authFetchMock.mockClear();
    await pulseApi.getIdeStatus('s1');
    expect(urlOf()).toContain('/sessions/s1/ide/status');
  });

  it('raiseFixPR posts to fix/complete', async () => {
    await pulseApi.raiseFixPR('s1', { base_branch: 'main' });
    expect(urlOf()).toContain('/sessions/s1/fix/complete');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().body).toBe(JSON.stringify({ base_branch: 'main' }));
  });

  it('POST start/retrigger/cancel actions', async () => {
    const cases = [
      [() => pulseApi.startPRReview({ a: 1 }), '/sessions/pr-review'],
      [() => pulseApi.retriggerSession('s1'), '/sessions/s1/retrigger'],
      [() => pulseApi.retriggerPRReview('s1'), '/sessions/s1/retrigger'],
      [() => pulseApi.cancelSession('s1'), '/sessions/s1/cancel'],
      [() => pulseApi.cancelAllSessions(), '/sessions/cancel-all'],
      [() => pulseApi.startRCA({ a: 1 }), '/sessions/rca'],
      [() => pulseApi.startFix({ a: 1 }), '/sessions/fix'],
      [() => pulseApi.startAgent({ a: 1 }), '/sessions/agent'],
    ];
    for (const [fn, fragment] of cases) {
      authFetchMock.mockClear();
      await fn();
      expect(urlOf()).toContain(fragment);
      expect(optsOf().method).toBe('POST');
    }
  });

  it('startFindingFix encodes ids', async () => {
    await pulseApi.startFindingFix('s 1', 'f/2', { x: 1 });
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/sessions/s%201/findings/f%2F2/fix');
  });

  it('submitFindingFeedback encodes ids and posts action', async () => {
    await pulseApi.submitFindingFeedback('s 1', 'f/2', { action: 'always_flag' });
    expect(urlOf()).toBe('https://pulse.test/api/v1/pulse/sessions/s%201/findings/f%2F2/feedback');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().body).toBe(JSON.stringify({ action: 'always_flag' }));
  });

  it('sendSteer wraps the message in a body', async () => {
    await pulseApi.sendSteer('s1', 'hello');
    expect(urlOf()).toContain('/sessions/s1/steer');
    expect(optsOf().body).toBe(JSON.stringify({ message: 'hello' }));
  });

  it('autonomy GET and PUT', async () => {
    await pulseApi.autonomy();
    expect(urlOf()).toContain('/autonomy');
    authFetchMock.mockClear();
    await pulseApi.updateAutonomy({ master: true });
    expect(optsOf().method).toBe('PUT');
    expect(optsOf().body).toBe(JSON.stringify({ master: true }));
  });

  it('git connection endpoints', async () => {
    await pulseApi.gitConnections();
    expect(urlOf()).toContain('/git-connections');
    authFetchMock.mockClear();
    await pulseApi.createGitConnection({ a: 1 });
    expect(optsOf().method).toBe('POST');
    authFetchMock.mockClear();
    await pulseApi.createGitConnectionFromAppConnection({ a: 1 });
    expect(urlOf()).toContain('/git-connections/from-app-connection');
    authFetchMock.mockClear();
    await pulseApi.rotateGitToken('g1', 'tok');
    expect(optsOf().body).toBe(JSON.stringify({ token: 'tok' }));
    authFetchMock.mockClear();
    await pulseApi.unlinkGitConnection('g1');
    expect(optsOf().method).toBe('DELETE');
    authFetchMock.mockClear();
    await pulseApi.backfillInbox('g1');
    expect(urlOf()).toContain('/git-connections/g1/backfill-inbox');
  });

  it('repo intelligence endpoints', async () => {
    await pulseApi.repoIntelligence();
    expect(urlOf()).toContain('/repo-intelligence');
    authFetchMock.mockClear();
    await pulseApi.triggerRepoIndex('r1');
    expect(urlOf()).toContain('/repo-intelligence/r1/index');
    authFetchMock.mockClear();
    await pulseApi.repoLinks({ x: 1 });
    expect(urlOf()).toContain('/repo-intelligence/links?x=1');
    authFetchMock.mockClear();
    await pulseApi.createRepoLink({ a: 1 });
    expect(optsOf().method).toBe('POST');
    authFetchMock.mockClear();
    await pulseApi.repoSuggestions({ a: 1 });
    expect(urlOf()).toContain('/repo-intelligence/suggestions?a=1');
    authFetchMock.mockClear();
    await pulseApi.packageDependencies({ a: 1 });
    expect(urlOf()).toContain('/repo-intelligence/dependencies?a=1');
    authFetchMock.mockClear();
    await pulseApi.approveRepoSuggestion('sg1');
    expect(urlOf()).toContain('/repo-intelligence/suggestions/sg1/approve');
    authFetchMock.mockClear();
    await pulseApi.rejectRepoSuggestion('sg1');
    expect(urlOf()).toContain('/repo-intelligence/suggestions/sg1/reject');
  });

  it('ticket endpoints', async () => {
    await pulseApi.tickets({ a: 1 });
    expect(urlOf()).toContain('/tickets?a=1');
    authFetchMock.mockClear();
    await pulseApi.ticket('t1');
    expect(urlOf()).toContain('/tickets/t1');
    authFetchMock.mockClear();
    await pulseApi.createTicket({ a: 1 });
    expect(optsOf().method).toBe('POST');
    authFetchMock.mockClear();
    await pulseApi.updateTicket('t1', { a: 1 });
    expect(optsOf().method).toBe('PATCH');
    authFetchMock.mockClear();
    await pulseApi.launchTicketFix('t1', { a: 1 });
    expect(urlOf()).toContain('/tickets/t1/launch-fix');
    authFetchMock.mockClear();
    await pulseApi.syncTickets({ a: 1 });
    expect(urlOf()).toContain('/tickets/sync');
  });

  it('flow/mode endpoints', async () => {
    await pulseApi.modes();
    expect(urlOf()).toContain('/modes');
    authFetchMock.mockClear();
    await pulseApi.flows();
    expect(urlOf()).toContain('/flows');
    authFetchMock.mockClear();
    await pulseApi.flow('fl1');
    expect(urlOf()).toContain('/flows/fl1');
    authFetchMock.mockClear();
    await pulseApi.createFlow({ a: 1 });
    expect(optsOf().method).toBe('POST');
    authFetchMock.mockClear();
    await pulseApi.runFlow('fl1', { a: 1 });
    expect(urlOf()).toContain('/flows/fl1/run');
    authFetchMock.mockClear();
    await pulseApi.flowRuns('fl1');
    expect(urlOf()).toContain('/flows/fl1/runs');
    authFetchMock.mockClear();
    await pulseApi.flowRun('run1');
    expect(urlOf()).toContain('/flow-runs/run1');
  });
});

describe('pulseApiService - SSE URL helpers', () => {
  beforeEach(() => {
    getBackendBaseUrlMock.mockReset().mockReturnValue('https://pulse.test');
    getValidAccessTokenMock.mockReset().mockResolvedValue('tok-1');
  });

  it('pulseEventsUrl appends a token query param', async () => {
    const url = await pulseEventsUrl('s1');
    expect(url).toBe('https://pulse.test/api/v1/pulse/sessions/s1/events/stream?token=tok-1');
  });

  it('pulseTestRunEventsUrl appends token and supports history=false', async () => {
    const url = await pulseTestRunEventsUrl('r1', { history: false });
    expect(url).toBe(
      'https://pulse.test/api/v1/pulse/test-runs/r1/events/stream?token=tok-1&history=false'
    );
  });

  it('pulseIndexEventsUrl appends token and omits history by default', async () => {
    const url = await pulseIndexEventsUrl('c1');
    expect(url).toBe(
      'https://pulse.test/api/v1/pulse/repo-intelligence/c1/index/stream?token=tok-1'
    );
  });

  it('pulseIndexEventsUrl sets history=false when requested', async () => {
    const url = await pulseIndexEventsUrl('c1', { history: false });
    expect(url).toContain('history=false');
    expect(url).toContain('token=tok-1');
  });
});
