import { describe, expect, it, vi, beforeEach } from 'vitest';

const { apiClientMock, getValidAccessTokenMock, getPulseBackendBaseUrlMock } = vi.hoisted(() => ({
  apiClientMock: vi.fn(),
  getValidAccessTokenMock: vi.fn(),
  getPulseBackendBaseUrlMock: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: apiClientMock,
  getValidAccessToken: getValidAccessTokenMock,
}));

vi.mock('@/lib/backendUrl', () => ({
  getPulseBackendBaseUrl: getPulseBackendBaseUrlMock,
}));

import {
  pulseApi,
  pulseEventsUrl,
  pulseIndexEventsUrl,
  securityScanEventsUrl,
  pulseTestRunEventsUrl,
} from '../pulseApiService';

const okResponse = (payload) => ({
  data: payload ?? null,
});

const rawResponse = (text) => ({
  data: text,
});

const errorResponse = (payload, status) => ({
  response: {
    data: payload,
    status,
  },
});

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('pulseApiService - request internals', () => {
  beforeEach(() => {
    apiClientMock.mockReset();
    getValidAccessTokenMock.mockReset();
    getPulseBackendBaseUrlMock.mockReset().mockReturnValue('https://pulse.test/');
  });

  it('uses the shared apiClient with the Pulse base URL and sends JSON content-type', async () => {
    apiClientMock.mockResolvedValue(okResponse({ ok: true }));
    await pulseApi.dashboard();
    expect(apiClientMock).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: 'https://pulse.test',
        preserveBaseURL: true,
        url: '/api/v1/pulse/dashboard',
        method: 'GET',
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      })
    );
  });

  it('parses a JSON body and returns the payload', async () => {
    apiClientMock.mockResolvedValue(okResponse({ items: [1, 2] }));
    await expect(pulseApi.dashboard()).resolves.toEqual({ items: [1, 2] });
  });

  it('returns null when the response body is empty', async () => {
    apiClientMock.mockResolvedValue(okResponse(null));
    await expect(pulseApi.dashboard()).resolves.toBeNull();
  });

  it('wraps non-JSON bodies in an error field', async () => {
    apiClientMock.mockResolvedValue(rawResponse('pulse-service unavailable'));
    await expect(pulseApi.dashboard()).resolves.toEqual({ error: 'pulse-service unavailable' });
  });

  it('throws the payload error message on a non-ok response', async () => {
    apiClientMock.mockRejectedValue(errorResponse({ error: 'boom' }, 500));
    await expect(pulseApi.dashboard()).rejects.toThrow('boom');
  });

  it('throws a status-based message when no error field is present', async () => {
    apiClientMock.mockRejectedValue(errorResponse({}, 503));
    await expect(pulseApi.dashboard()).rejects.toThrow('Pulse request failed (503)');
  });

  it('merges custom headers with the default content type', async () => {
    apiClientMock.mockResolvedValue(okResponse({}));
    await pulseApi.createInboxItem({ name: 'x' });
    const opts = apiClientMock.mock.calls[0][0];
    expect(opts.method).toBe('POST');
    expect(opts.data).toBe(JSON.stringify({ name: 'x' }));
    expect(opts.headers['Content-Type']).toBe('application/json');
  });
});

describe('pulseApiService - endpoint mapping', () => {
  beforeEach(() => {
    apiClientMock.mockReset().mockResolvedValue(okResponse({}));
    getPulseBackendBaseUrlMock.mockReset().mockReturnValue('https://pulse.test');
  });

  const urlOf = () => apiClientMock.mock.calls[0][0].url;
  const optsOf = () => apiClientMock.mock.calls[0][0];

  it('GET inbox with query params', async () => {
    await pulseApi.inbox({ status: 'open', page: 2 });
    expect(urlOf()).toBe('/api/v1/pulse/inbox?status=open&page=2');
  });

  it('GET sessions and session detail', async () => {
    await pulseApi.sessions({ q: 'a' });
    expect(urlOf()).toBe('/api/v1/pulse/sessions?q=a');
    apiClientMock.mockClear();
    await pulseApi.session('s1');
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s1');
  });

  it('session sub-resources', async () => {
    await pulseApi.sessionEvents('s1');
    expect(urlOf()).toContain('/sessions/s1/events');
    apiClientMock.mockClear();
    await pulseApi.prReview('s1');
    expect(urlOf()).toContain('/sessions/s1/pr-review');
    expect(optsOf().skipUnauthorizedLogout).toBe(true);
    apiClientMock.mockClear();
    await pulseApi.editorComments('s 1');
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s%201/editor-comments');
    apiClientMock.mockClear();
    await pulseApi.editorReviews({
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      head_sha: 'abc',
    });
    expect(urlOf()).toBe(
      '/api/v1/pulse/editor/reviews?repo_full_name=MsysTechnologiesllc%2Faziron-ui&head_sha=abc'
    );
    apiClientMock.mockClear();
    await pulseApi.createEditorToken({ scopes: ['pulse:comments:read'] });
    expect(urlOf()).toBe('/api/v1/pulse/editor/token');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().data).toBe(JSON.stringify({ scopes: ['pulse:comments:read'] }));
    apiClientMock.mockClear();
    await pulseApi.resolveEditorComment('s 1', 'c/2');
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s%201/editor-comments/c%2F2/resolve');
    expect(optsOf().method).toBe('POST');
    apiClientMock.mockClear();
    await pulseApi.rca('s1');
    expect(urlOf()).toContain('/sessions/s1/rca');
    apiClientMock.mockClear();
    await pulseApi.fix('s1');
    expect(urlOf()).toContain('/sessions/s1/fix');
    apiClientMock.mockClear();
    await pulseApi.sessionContext('s1');
    expect(urlOf()).toContain('/sessions/s1/context');
    apiClientMock.mockClear();
    await pulseApi.sessionEvidence('s1');
    expect(urlOf()).toContain('/sessions/s1/evidence');
  });

  it('getChanges with and without base branch', async () => {
    await pulseApi.getChanges('s1');
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s1/changes');
    apiClientMock.mockClear();
    await pulseApi.getChanges('s1', 'feature/x y');
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s1/changes?base=feature%2Fx%20y');
  });

  it('getBranches and getIdeStatus', async () => {
    await pulseApi.getBranches('s1');
    expect(urlOf()).toContain('/sessions/s1/branches');
    apiClientMock.mockClear();
    await pulseApi.getIdeStatus('s1');
    expect(urlOf()).toContain('/sessions/s1/ide/status');
  });

  it('raiseFixPR posts to fix/complete', async () => {
    await pulseApi.raiseFixPR('s1', { base_branch: 'main' });
    expect(urlOf()).toContain('/sessions/s1/fix/complete');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().data).toBe(JSON.stringify({ base_branch: 'main' }));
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
      apiClientMock.mockClear();
      await fn();
      expect(urlOf()).toContain(fragment);
      expect(optsOf().method).toBe('POST');
    }
  });

  it('adds command-control request IDs for GitHub session actions', async () => {
    await pulseApi.startPRReview({ a: 1 });
    expect(JSON.parse(optsOf().data)).toEqual(
      expect.objectContaining({
        a: 1,
        client_request_id: expect.stringMatching(uuidPattern),
      })
    );

    apiClientMock.mockClear();
    await pulseApi.startRCA({ title: 'incident' });
    expect(JSON.parse(optsOf().data)).toEqual(
      expect.objectContaining({
        title: 'incident',
        client_request_id: expect.stringMatching(uuidPattern),
      })
    );

    apiClientMock.mockClear();
    await pulseApi.retriggerSession('s1');
    expect(optsOf().headers['Idempotency-Key']).toEqual(expect.stringMatching(uuidPattern));

    apiClientMock.mockClear();
    await pulseApi.retriggerPRReview('s1');
    expect(optsOf().headers['Idempotency-Key']).toEqual(expect.stringMatching(uuidPattern));
  });

  it('preserves caller-supplied client_request_id for session starts', async () => {
    const clientRequestId = '11111111-1111-4111-8111-111111111111';
    await pulseApi.startRCA({ title: 'incident', client_request_id: clientRequestId });
    expect(JSON.parse(optsOf().data).client_request_id).toBe(clientRequestId);
  });

  it('startFindingFix encodes ids', async () => {
    await pulseApi.startFindingFix('s 1', 'f/2', { x: 1 });
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s%201/findings/f%2F2/fix');
  });

  it('submitFindingFeedback encodes ids and posts action', async () => {
    await pulseApi.submitFindingFeedback('s 1', 'f/2', { action: 'always_flag' });
    expect(urlOf()).toBe('/api/v1/pulse/sessions/s%201/findings/f%2F2/feedback');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().data).toBe(JSON.stringify({ action: 'always_flag' }));
  });

  it('sendSteer wraps the message in a body', async () => {
    await pulseApi.sendSteer('s1', 'hello');
    expect(urlOf()).toContain('/sessions/s1/steer');
    expect(optsOf().data).toBe(JSON.stringify({ message: 'hello' }));
  });

  it('autonomy GET and PUT', async () => {
    await pulseApi.autonomy();
    expect(urlOf()).toContain('/autonomy');
    apiClientMock.mockClear();
    await pulseApi.updateAutonomy({ master: true });
    expect(optsOf().method).toBe('PUT');
    expect(optsOf().data).toBe(JSON.stringify({ master: true }));
  });

  it('git connection endpoints', async () => {
    await pulseApi.gitConnections();
    expect(urlOf()).toContain('/git-connections');
    apiClientMock.mockClear();
    await pulseApi.createGitConnection({ a: 1 });
    expect(optsOf().method).toBe('POST');
    apiClientMock.mockClear();
    await pulseApi.createGitConnectionFromAppConnection({ a: 1 });
    expect(urlOf()).toContain('/git-connections/from-app-connection');
    apiClientMock.mockClear();
    await pulseApi.rotateGitToken('g1', 'tok');
    expect(optsOf().data).toBe(JSON.stringify({ token: 'tok' }));
    apiClientMock.mockClear();
    await pulseApi.unlinkGitConnection('g1');
    expect(optsOf().method).toBe('DELETE');
    apiClientMock.mockClear();
    await pulseApi.backfillInbox('g1');
    expect(urlOf()).toContain('/git-connections/g1/backfill-inbox');
  });

  it('repo intelligence endpoints', async () => {
    await pulseApi.repoIntelligence();
    expect(urlOf()).toContain('/repo-intelligence');
    apiClientMock.mockClear();
    await pulseApi.triggerRepoIndex('r1');
    expect(urlOf()).toContain('/repo-intelligence/r1/index');
    apiClientMock.mockClear();
    await pulseApi.repoLinks({ x: 1 });
    expect(urlOf()).toContain('/repo-intelligence/links?x=1');
    apiClientMock.mockClear();
    await pulseApi.createRepoLink({ a: 1 });
    expect(optsOf().method).toBe('POST');
    apiClientMock.mockClear();
    await pulseApi.repoSuggestions({ a: 1 });
    expect(urlOf()).toContain('/repo-intelligence/suggestions?a=1');
    apiClientMock.mockClear();
    await pulseApi.packageDependencies({ a: 1 });
    expect(urlOf()).toContain('/repo-intelligence/dependencies?a=1');
    apiClientMock.mockClear();
    await pulseApi.approveRepoSuggestion('sg1');
    expect(urlOf()).toContain('/repo-intelligence/suggestions/sg1/approve');
    apiClientMock.mockClear();
    await pulseApi.rejectRepoSuggestion('sg1');
    expect(urlOf()).toContain('/repo-intelligence/suggestions/sg1/reject');
  });

  it('ticket endpoints', async () => {
    await pulseApi.tickets({ a: 1 });
    expect(urlOf()).toContain('/tickets?a=1');
    apiClientMock.mockClear();
    await pulseApi.ticket('t1');
    expect(urlOf()).toContain('/tickets/t1');
    apiClientMock.mockClear();
    await pulseApi.createTicket({ a: 1 });
    expect(optsOf().method).toBe('POST');
    apiClientMock.mockClear();
    await pulseApi.updateTicket('t1', { a: 1 });
    expect(optsOf().method).toBe('PATCH');
    apiClientMock.mockClear();
    await pulseApi.launchTicketFix('t1', { a: 1 });
    expect(urlOf()).toContain('/tickets/t1/launch-fix');
    apiClientMock.mockClear();
    await pulseApi.syncTickets({ a: 1 });
    expect(urlOf()).toContain('/tickets/sync');
  });

  it('security scan endpoints', async () => {
    await pulseApi.securityOverview();
    expect(urlOf()).toBe('/api/v1/pulse/security/overview');
    apiClientMock.mockClear();

    await pulseApi.securityScans({ connection_id: 'g1', status: 'completed' });
    expect(urlOf()).toBe('/api/v1/pulse/security/scans?connection_id=g1&status=completed');
    apiClientMock.mockClear();

    await pulseApi.securityScan('scan/1');
    expect(urlOf()).toBe('/api/v1/pulse/security/scans/scan%2F1');
    apiClientMock.mockClear();

    await pulseApi.startSecurityScan({ connection_id: 'g1', scanners: ['trivy'] });
    expect(urlOf()).toBe('/api/v1/pulse/security/scans');
    expect(optsOf().method).toBe('POST');
    expect(optsOf().data).toBe(JSON.stringify({ connection_id: 'g1', scanners: ['trivy'] }));
    apiClientMock.mockClear();

    await pulseApi.cancelSecurityScan('scan/1');
    expect(urlOf()).toBe('/api/v1/pulse/security/scans/scan%2F1/cancel');
    expect(optsOf().method).toBe('POST');
    apiClientMock.mockClear();

    await pulseApi.securityFindings('scan/1', { severity: 'high', state: 'new' });
    expect(urlOf()).toBe('/api/v1/pulse/security/scans/scan%2F1/findings?severity=high&state=new');
    apiClientMock.mockClear();

    await pulseApi.securityDefectDojoExport('scan/1');
    expect(urlOf()).toBe('/api/v1/pulse/security/scans/scan%2F1/defectdojo');
    apiClientMock.mockClear();

    await pulseApi.updateSecurityFinding('finding/1', { triage_state: 'accepted_risk' });
    expect(urlOf()).toBe('/api/v1/pulse/security/findings/finding%2F1');
    expect(optsOf().method).toBe('PATCH');
    apiClientMock.mockClear();

    await pulseApi.fixSecurityFindings({ finding_ids: ['finding/1'] });
    expect(urlOf()).toBe('/api/v1/pulse/security/findings/fix');
    expect(optsOf().method).toBe('POST');
  });

  it('run detail and lens reads forward optional auth handling flags', async () => {
    await pulseApi.testRun('r1', { skipUnauthorizedLogout: true });
    expect(urlOf()).toBe('/api/v1/pulse/test-runs/r1');
    expect(optsOf().skipUnauthorizedLogout).toBe(true);

    apiClientMock.mockClear();
    await pulseApi.runLens('r1', 'change-graph', { skipUnauthorizedLogout: true });
    expect(urlOf()).toBe('/api/v1/pulse/test-runs/r1/lens/change-graph');
    expect(optsOf().skipUnauthorizedLogout).toBe(true);
  });

  it('flow/mode endpoints', async () => {
    await pulseApi.modes();
    expect(urlOf()).toContain('/modes');
    apiClientMock.mockClear();
    await pulseApi.flows();
    expect(urlOf()).toContain('/flows');
    apiClientMock.mockClear();
    await pulseApi.flow('fl1');
    expect(urlOf()).toContain('/flows/fl1');
    apiClientMock.mockClear();
    await pulseApi.createFlow({ a: 1 });
    expect(optsOf().method).toBe('POST');
    apiClientMock.mockClear();
    await pulseApi.runFlow('fl1', { a: 1 });
    expect(urlOf()).toContain('/flows/fl1/run');
    apiClientMock.mockClear();
    await pulseApi.flowRuns('fl1');
    expect(urlOf()).toContain('/flows/fl1/runs');
    apiClientMock.mockClear();
    await pulseApi.flowRun('run1');
    expect(urlOf()).toContain('/flow-runs/run1');
  });
});

describe('pulseApiService - SSE URL helpers', () => {
  beforeEach(() => {
    getPulseBackendBaseUrlMock.mockReset().mockReturnValue('https://pulse.test');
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

  it('securityScanEventsUrl reuses the session event stream URL', async () => {
    const url = await securityScanEventsUrl('session-1');
    expect(url).toBe(
      'https://pulse.test/api/v1/pulse/sessions/session-1/events/stream?token=tok-1'
    );
  });
});
