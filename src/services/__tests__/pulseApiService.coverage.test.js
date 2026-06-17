import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetch, getValidAccessToken, getBackendBaseUrl } = vi.hoisted(() => ({
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(),
  getBackendBaseUrl: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  authFetch: (...a) => authFetch(...a),
  getValidAccessToken: (...a) => getValidAccessToken(...a),
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: (...a) => getBackendBaseUrl(...a),
}));

import { pulseApi, pulseEventsUrl, pulseIndexEventsUrl } from '../pulseApiService';

const BASE = 'https://api.example.com';
const PULSE = '/api/v1/pulse';

// Build a Response-like object for authFetch (uses .text(), .ok, .status).
function textResponse(body, { ok = true, status = 200 } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return { ok, status, text: () => Promise.resolve(text) };
}

describe('pulseApiService', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // trailing slash to exercise the strip regex in pulseBaseUrl
    getBackendBaseUrl.mockReturnValue(`${BASE}/`);
    getValidAccessToken.mockReset();
    authFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const lastUrl = () => authFetch.mock.calls.at(-1)[0];
  const lastOpts = () => authFetch.mock.calls.at(-1)[1];

  describe('request helper — URL building + response branches', () => {
    it('strips trailing slash(es) from base and parses a JSON body', async () => {
      getBackendBaseUrl.mockReturnValue(`${BASE}///`);
      authFetch.mockResolvedValue(textResponse({ items: [1, 2] }));
      const res = await pulseApi.dashboard();
      expect(res).toEqual({ items: [1, 2] });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/dashboard`);
      expect(lastOpts().headers['Content-Type']).toBe('application/json');
    });

    it('keeps leading-slash paths intact', async () => {
      authFetch.mockResolvedValue(textResponse({ ok: true }));
      await pulseApi.session('abc');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/abc`);
    });

    it('returns null payload when the response body is empty', async () => {
      authFetch.mockResolvedValue(textResponse('', { ok: true }));
      const res = await pulseApi.dashboard();
      expect(res).toBeNull();
    });

    it('wraps a non-JSON body as { error: text } and throws it on non-ok', async () => {
      authFetch.mockResolvedValue(
        textResponse('pulse-service unavailable', { ok: false, status: 502 })
      );
      await expect(pulseApi.dashboard()).rejects.toThrow('pulse-service unavailable');
    });

    it('throws the JSON error field on non-ok', async () => {
      authFetch.mockResolvedValue(textResponse({ error: 'forbidden' }, { ok: false, status: 403 }));
      await expect(pulseApi.dashboard()).rejects.toThrow('forbidden');
    });

    it('throws a generic status message when non-ok body has no error field', async () => {
      authFetch.mockResolvedValue(textResponse({ detail: 'x' }, { ok: false, status: 404 }));
      await expect(pulseApi.dashboard()).rejects.toThrow('Pulse request failed (404)');
    });

    it('merges caller headers with the default Content-Type', async () => {
      authFetch.mockResolvedValue(textResponse({ ok: true }));
      await pulseApi.raiseFixPR('s1', { base_branch: 'main' });
      expect(lastOpts().headers['Content-Type']).toBe('application/json');
    });
  });

  describe('GET endpoints', () => {
    beforeEach(() => {
      authFetch.mockResolvedValue(textResponse({ ok: true }));
    });

    it('inbox builds a query string from params (default {})', async () => {
      await pulseApi.inbox({ status: 'open', limit: 5 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/inbox?status=open&limit=5`);

      await pulseApi.inbox();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/inbox?`);
    });

    it('sessions builds a query string from params', async () => {
      await pulseApi.sessions({ type: 'rca' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions?type=rca`);
    });

    it('session-scoped GETs build their id URLs', async () => {
      await pulseApi.sessionEvents('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/events`);

      await pulseApi.prReview('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/pr-review`);

      await pulseApi.rca('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/rca`);

      await pulseApi.fix('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/fix`);

      await pulseApi.sessionContext('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/context`);

      await pulseApi.sessionEvidence('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/evidence`);

      await pulseApi.getBranches('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/branches`);

      await pulseApi.getIdeStatus('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/ide/status`);
    });

    it('getChanges omits base when not provided and encodes it when provided', async () => {
      await pulseApi.getChanges('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/changes`);

      await pulseApi.getChanges('s1', 'feature/x y');
      expect(lastUrl()).toBe(
        `${BASE}${PULSE}/sessions/s1/changes?base=${encodeURIComponent('feature/x y')}`
      );
    });

    it('autonomy / gitConnections / repoIntelligence GETs', async () => {
      await pulseApi.autonomy();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/autonomy`);

      await pulseApi.gitConnections();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/git-connections`);

      await pulseApi.repoIntelligence();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence`);
    });

    it('repo-intelligence list GETs build query strings', async () => {
      await pulseApi.repoLinks({ q: 'a' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/links?q=a`);

      await pulseApi.repoSuggestions({ q: 'b' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/suggestions?q=b`);

      await pulseApi.packageDependencies({ q: 'c' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/dependencies?q=c`);

      // exercise the default {} param path
      await pulseApi.repoLinks();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/links?`);
    });

    it('tickets / ticket GETs', async () => {
      await pulseApi.tickets({ project: 'p1' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/tickets?project=p1`);

      await pulseApi.ticket('t1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/tickets/t1`);
    });

    it('flow catalog GETs', async () => {
      await pulseApi.modes();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/modes`);

      await pulseApi.flows();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/flows`);

      await pulseApi.flow('f1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/flows/f1`);

      await pulseApi.flowRuns('f1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/flows/f1/runs`);

      await pulseApi.flowRun('r1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/flow-runs/r1`);
    });
  });

  describe('POST / PUT / PATCH / DELETE endpoints', () => {
    beforeEach(() => {
      authFetch.mockResolvedValue(textResponse({ ok: true }));
    });

    it('createInboxItem POSTs a JSON body', async () => {
      await pulseApi.createInboxItem({ title: 'x' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/inbox`);
      expect(lastOpts().method).toBe('POST');
      expect(JSON.parse(lastOpts().body)).toEqual({ title: 'x' });
    });

    it('raiseFixPR POSTs and defaults data to {}', async () => {
      await pulseApi.raiseFixPR('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/fix/complete`);
      expect(lastOpts().method).toBe('POST');
      expect(JSON.parse(lastOpts().body)).toEqual({});
    });

    it('startPRReview / startRCA / startFix / startAgent POST bodies', async () => {
      await pulseApi.startPRReview({ pr: 1 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/pr-review`);
      expect(JSON.parse(lastOpts().body)).toEqual({ pr: 1 });

      await pulseApi.startRCA({ a: 1 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/rca`);

      await pulseApi.startFix({ b: 2 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/fix`);

      await pulseApi.startAgent({ c: 3 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/agent`);
      expect(JSON.parse(lastOpts().body)).toEqual({ c: 3 });
    });

    it('session lifecycle POSTs with no body', async () => {
      await pulseApi.retriggerSession('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/retrigger`);
      expect(lastOpts().method).toBe('POST');

      await pulseApi.retriggerPRReview('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/retrigger`);

      await pulseApi.cancelSession('s1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/cancel`);

      await pulseApi.cancelAllSessions();
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/cancel-all`);
    });

    it('startFindingFix encodes ids and defaults data to {}', async () => {
      await pulseApi.startFindingFix('sess id', 'find/id', { foo: 1 });
      expect(lastUrl()).toBe(
        `${BASE}${PULSE}/sessions/${encodeURIComponent('sess id')}/findings/${encodeURIComponent('find/id')}/fix`
      );
      expect(JSON.parse(lastOpts().body)).toEqual({ foo: 1 });

      await pulseApi.startFindingFix('s', 'f');
      expect(JSON.parse(lastOpts().body)).toEqual({});
    });

    it('updateAutonomy PUTs a patch', async () => {
      await pulseApi.updateAutonomy({ master: true });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/autonomy`);
      expect(lastOpts().method).toBe('PUT');
      expect(JSON.parse(lastOpts().body)).toEqual({ master: true });
    });

    it('git-connection mutations', async () => {
      await pulseApi.createGitConnection({ name: 'gh' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/git-connections`);
      expect(lastOpts().method).toBe('POST');

      await pulseApi.createGitConnectionFromAppConnection({ appId: 1 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/git-connections/from-app-connection`);
      expect(JSON.parse(lastOpts().body)).toEqual({ appId: 1 });

      await pulseApi.rotateGitToken('c1', 'secret');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/git-connections/c1/rotate-token`);
      expect(JSON.parse(lastOpts().body)).toEqual({ token: 'secret' });

      await pulseApi.unlinkGitConnection('c1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/git-connections/c1`);
      expect(lastOpts().method).toBe('DELETE');

      await pulseApi.backfillInbox('c1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/git-connections/c1/backfill-inbox`);
      expect(lastOpts().method).toBe('POST');
    });

    it('repo-intelligence mutations', async () => {
      await pulseApi.triggerRepoIndex('r1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/r1/index`);
      expect(lastOpts().method).toBe('POST');

      await pulseApi.createRepoLink({ url: 'x' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/links`);
      expect(JSON.parse(lastOpts().body)).toEqual({ url: 'x' });

      await pulseApi.approveRepoSuggestion('sg1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/suggestions/sg1/approve`);

      await pulseApi.rejectRepoSuggestion('sg1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/repo-intelligence/suggestions/sg1/reject`);
    });

    it('ticket mutations + flow mutations + steer', async () => {
      await pulseApi.createTicket({ t: 1 });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/tickets`);
      expect(lastOpts().method).toBe('POST');

      await pulseApi.updateTicket('t1', { status: 'done' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/tickets/t1`);
      expect(lastOpts().method).toBe('PATCH');
      expect(JSON.parse(lastOpts().body)).toEqual({ status: 'done' });

      await pulseApi.launchTicketFix('t1');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/tickets/t1/launch-fix`);
      expect(JSON.parse(lastOpts().body)).toEqual({});

      await pulseApi.syncTickets({ src: 'jira' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/tickets/sync`);

      await pulseApi.createFlow({ name: 'f' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/flows`);

      await pulseApi.runFlow('f1', { trigger_type: 'issue' });
      expect(lastUrl()).toBe(`${BASE}${PULSE}/flows/f1/run`);
      expect(JSON.parse(lastOpts().body)).toEqual({ trigger_type: 'issue' });

      await pulseApi.runFlow('f1');
      expect(JSON.parse(lastOpts().body)).toEqual({});

      await pulseApi.sendSteer('s1', 'go left');
      expect(lastUrl()).toBe(`${BASE}${PULSE}/sessions/s1/steer`);
      expect(JSON.parse(lastOpts().body)).toEqual({ message: 'go left' });
    });
  });

  describe('pulseEventsUrl', () => {
    it('builds the authed SSE stream URL with a token query param', async () => {
      getValidAccessToken.mockResolvedValue('tok 123');
      const url = await pulseEventsUrl('s9');
      const params = new URLSearchParams({ token: 'tok 123' });
      expect(url).toBe(`${BASE}${PULSE}/sessions/s9/events/stream?${params.toString()}`);
      expect(url).toContain('token=');
    });
  });

  describe('pulseIndexEventsUrl', () => {
    it('builds the index stream URL with a token and no history flag by default', async () => {
      getValidAccessToken.mockResolvedValue('abc');
      const url = await pulseIndexEventsUrl('c1');
      expect(url.startsWith(`${BASE}${PULSE}/repo-intelligence/c1/index/stream?`)).toBe(true);
      expect(url).toContain('token=abc');
      expect(url).not.toContain('history=');
    });

    it('adds history=false when options.history === false', async () => {
      getValidAccessToken.mockResolvedValue('abc');
      const url = await pulseIndexEventsUrl('c1', { history: false });
      expect(url).toContain('history=false');
      expect(url).toContain('token=abc');
    });

    it('does NOT add history flag when options.history is truthy/undefined', async () => {
      getValidAccessToken.mockResolvedValue('abc');
      const url = await pulseIndexEventsUrl('c1', { history: true });
      expect(url).not.toContain('history=');
    });
  });
});
