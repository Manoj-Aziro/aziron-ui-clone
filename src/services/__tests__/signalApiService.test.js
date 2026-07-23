import { beforeEach, describe, expect, it, vi } from 'vitest';

// Real API_ENDPOINTS.SIGNAL is used (not mocked) so this test also guards against
// constants.js drifting out of sync with the paths signalApiService expects.
const apiClient = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
  authFetch: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClient, authFetch: apiClient.authFetch }));

import { signalApi } from '../signalApiService';
import { API_ENDPOINTS } from '@/constants';

const SIGNAL = API_ENDPOINTS.SIGNAL;

describe('signalApiService', () => {
  beforeEach(() => {
    apiClient.get.mockReset().mockResolvedValue({ data: { ok: 'get' } });
    apiClient.post.mockReset().mockResolvedValue({ data: { ok: 'post' } });
    apiClient.put.mockReset().mockResolvedValue({ data: { ok: 'put' } });
    apiClient.delete.mockReset().mockResolvedValue({ data: { ok: 'delete' } });
    apiClient.authFetch.mockReset();
  });

  it('overview() GETs the overview endpoint and returns response.data', async () => {
    apiClient.get.mockResolvedValue({ data: { incidents: 1 } });
    await expect(signalApi.overview()).resolves.toEqual({ incidents: 1 });
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.OVERVIEW, { params: {} });
  });

  it('meta() GETs runtime identity and sourceHealth() forwards filters', async () => {
    await signalApi.meta();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.META);
    await signalApi.sourceHealth({ environment: 'stg01' });
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.SOURCE_HEALTH, {
      params: { environment: 'stg01' },
    });
  });

  it('events() GETs with default empty params', async () => {
    await signalApi.events();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.EVENTS, { params: {} });
  });

  it('events() forwards limit/q/source/decision params', async () => {
    const params = { limit: 50, q: 'timeout', source: 'cloudwatch', decision: 'new_incident' };
    await signalApi.events(params);
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.EVENTS, { params });
  });

  it('event(id) GETs the single-event endpoint', async () => {
    await signalApi.event('ev-1');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.EVENT('ev-1'));
  });

  it('streamUrl() returns an absolute SSE URL with an encoded reconnect cursor', () => {
    const url = new URL(signalApi.streamUrl({ cursor: 'opaque cursor/1', source: 'prometheus' }));
    expect(url.pathname).toBe(SIGNAL.STREAM);
    expect(url.searchParams.get('cursor')).toBe('opaque cursor/1');
    expect(url.searchParams.get('source')).toBe('prometheus');
  });

  it('streamEvents() authenticates a fetch stream and emits its reconnect cursor + event', async () => {
    const reader = {
      read: vi
        .fn()
        .mockResolvedValueOnce({
          done: false,
          value: new TextEncoder().encode(
            ': ready\n\nid: cursor-2\nevent: signal.event\ndata: {"event_id":"EVT-2"}\n\n'
          ),
        })
        .mockResolvedValueOnce({ done: true, value: undefined }),
    };
    apiClient.authFetch.mockResolvedValue({
      ok: true,
      status: 200,
      body: { getReader: () => reader },
    });
    const onOpen = vi.fn();
    const onCursor = vi.fn();
    const onEvent = vi.fn();

    await signalApi.streamEvents(
      { cursor: 'cursor-1' },
      { signal: new AbortController().signal, onOpen, onCursor, onEvent }
    );

    const [url, options] = apiClient.authFetch.mock.calls[0];
    expect(new URL(url).searchParams.get('cursor')).toBe('cursor-1');
    expect(options.headers.Accept).toBe('text/event-stream');
    expect(onOpen).toHaveBeenCalledOnce();
    expect(onCursor).toHaveBeenCalledWith('cursor-2');
    expect(onEvent).toHaveBeenCalledWith({ event_id: 'EVT-2' }, 'cursor-2');
  });

  it('incidents() GETs with default empty params', async () => {
    await signalApi.incidents();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.INCIDENTS, { params: {} });
  });

  it('incidents() forwards state/q params', async () => {
    await signalApi.incidents({ state: 'OPEN', q: 'db' });
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.INCIDENTS, {
      params: { state: 'OPEN', q: 'db' },
    });
  });

  it('incident(id) GETs the single-incident endpoint', async () => {
    await signalApi.incident('INC-1');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.INCIDENT('INC-1'));
  });

  it('declare() POSTs the declare body', async () => {
    const body = { service: 'orders-api', severity: 'P2', title: 'broken' };
    await signalApi.declare(body);
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.DECLARE, body);
  });

  it('resolveIncident(id) POSTs to the resolve endpoint with no body', async () => {
    await signalApi.resolveIncident('INC-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.RESOLVE_INCIDENT('INC-1'));
  });

  it('overrideResolveIncident(id, reason) POSTs an auditable reason', async () => {
    await signalApi.overrideResolveIncident('INC-1', 'recovery telemetry unavailable');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.OVERRIDE_RESOLVE_INCIDENT('INC-1'), {
      reason: 'recovery telemetry unavailable',
    });
  });

  it('reopenIncident(id, reason) POSTs only the reason and leaves actor identity to the JWT', async () => {
    await signalApi.reopenIncident('INC-1', 'recovery evidence is contradictory');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.REOPEN_INCIDENT('INC-1'), {
      reason: 'recovery evidence is contradictory',
    });
  });

  it('ackIncident(id) POSTs without an actor payload', async () => {
    await signalApi.ackIncident('INC-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.ACK_INCIDENT('INC-1'));
  });

  it('assignIncident(id, owner) POSTs only the selected owner', async () => {
    await signalApi.assignIncident('INC-1', 'orders-oncall');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.ASSIGN_INCIDENT('INC-1'), {
      owner: 'orders-oncall',
    });
  });

  it('addIncidentNote(id, text) POSTs the note without actor identity', async () => {
    await signalApi.addIncidentNote('INC-1', 'Rollback validated');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.INCIDENT_NOTES('INC-1'), {
      text: 'Rollback validated',
    });
  });

  it('addIncidentFeedback(id, kind, note) POSTs explicit operator feedback without actor identity', async () => {
    await signalApi.addIncidentFeedback('INC-1', 'false_merge', 'unrelated resources');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.INCIDENT_FEEDBACK('INC-1'), {
      kind: 'false_merge',
      note: 'unrelated resources',
    });
  });

  it('refreshIncidentEvidence(id) POSTs without a body', async () => {
    await signalApi.refreshIncidentEvidence('INC-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.REFRESH_INCIDENT_EVIDENCE('INC-1'));
  });

  it('loads, refreshes, and reviews response-plan decisions through explicit endpoints', async () => {
    await signalApi.responsePlan('INC-1');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.RESPONSE_PLAN('INC-1'));

    await signalApi.refreshResponsePlan('INC-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.REFRESH_RESPONSE_PLAN('INC-1'));

    await signalApi.reviewResponseDecision(
      'INC-1',
      'INC-1-R001-D01',
      'accepted',
      'validated externally'
    );
    expect(apiClient.post).toHaveBeenCalledWith(
      SIGNAL.REVIEW_RESPONSE_DECISION('INC-1', 'INC-1-R001-D01'),
      { disposition: 'accepted', note: 'validated externally' }
    );
  });

  it('loads and refreshes the incident decision pack through authenticated endpoints', async () => {
    await signalApi.decisionPack('INC-1');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.DECISION_PACK('INC-1'));

    await signalApi.refreshDecisionPack('INC-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.REFRESH_DECISION_PACK('INC-1'));
  });

  it('loads and records resolution learning through the authenticated incident endpoint', async () => {
    await signalApi.resolutionLearning('INC-1');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.RESOLUTION_LEARNING('INC-1'));

    const outcome = {
      cause_category: 'capacity',
      root_cause: 'Worker queue exhausted',
      mitigation: 'Raised worker count',
      effectiveness: 'effective',
      evidence_refs: ['EVT-1'],
    };
    await signalApi.recordResolutionOutcome('INC-1', outcome);
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.RESOLUTION_LEARNING('INC-1'), outcome);
  });

  it('services() GETs the canonical service catalog with optional filters', async () => {
    await signalApi.services({ environment: 'stg01' });
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.SERVICES, {
      params: { environment: 'stg01' },
    });
  });

  it('postmortem(id) retrieves markdown through the authenticated API client', async () => {
    apiClient.get.mockResolvedValue({ data: '# Incident INC-1' });

    await expect(signalApi.postmortem('INC-1')).resolves.toBe('# Incident INC-1');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.POSTMORTEM('INC-1'), {
      headers: { Accept: 'text/markdown' },
      responseType: 'text',
    });
  });

  it('runAction(id, name, body) POSTs to the actions endpoint', async () => {
    await signalApi.runAction('INC-1', 'rollback', { by: 'a@b.com' });
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.RUN_ACTION('INC-1', 'rollback'), {
      by: 'a@b.com',
    });
  });

  it('maintenance() GETs the maintenance list', async () => {
    await signalApi.maintenance();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.MAINTENANCE);
  });

  it('addMaintenance() POSTs a new window', async () => {
    const body = { service: 'orders-api', until: '2026-07-04T00:00:00Z' };
    await signalApi.addMaintenance(body);
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.MAINTENANCE, body);
  });

  it('endMaintenance(id) POSTs to the end endpoint', async () => {
    await signalApi.endMaintenance('mw-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.END_MAINTENANCE('mw-1'));
  });

  it('topology() GETs the topology graph', async () => {
    await signalApi.topology();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.TOPOLOGY);
  });

  it('addEdge() POSTs a new topology edge', async () => {
    const body = { from: 'orders-api', to: 'orders-db' };
    await signalApi.addEdge(body);
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.TOPOLOGY_EDGES, body);
  });

  it('chains() GETs the causal chains', async () => {
    await signalApi.chains();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.CHAINS);
  });

  it('upsertChain() POSTs a new/updated chain', async () => {
    const body = { name: 'db-saturation', steps: [] };
    await signalApi.upsertChain(body);
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.CHAINS, body);
  });

  it('updateChain(name, body) PUTs the named chain', async () => {
    const body = { steps: [] };
    await signalApi.updateChain('db-saturation', body);
    expect(apiClient.put).toHaveBeenCalledWith(SIGNAL.CHAIN('db-saturation'), body);
  });

  it('deleteChain(name) DELETEs the named chain', async () => {
    await signalApi.deleteChain('db-saturation');
    expect(apiClient.delete).toHaveBeenCalledWith(SIGNAL.CHAIN('db-saturation'));
  });

  it('proposals(params) GETs the tenant-scoped ratification queue', async () => {
    await signalApi.proposals({ status: 'pending' });
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.PROPOSALS, {
      params: { status: 'pending' },
    });
  });

  it('refreshProposals() POSTs the discovery refresh endpoint', async () => {
    await signalApi.refreshProposals();
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.REFRESH_PROPOSALS);
  });

  it('approveProposal(id) POSTs the native-write ratification endpoint', async () => {
    await signalApi.approveProposal('PROP-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.APPROVE_PROPOSAL('PROP-1'));
  });

  it('rejectProposal(id) POSTs the no-dispatch endpoint', async () => {
    await signalApi.rejectProposal('PROP-1');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.REJECT_PROPOSAL('PROP-1'));
  });

  it('hygiene() GETs the hygiene report', async () => {
    await signalApi.hygiene();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.HYGIENE);
  });

  it('config() GETs the engine config', async () => {
    await signalApi.config();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.CONFIG);
  });

  it('putConfig() PUTs the updated engine config', async () => {
    const body = { weights: { signature: 0.4 } };
    await signalApi.putConfig(body);
    expect(apiClient.put).toHaveBeenCalledWith(SIGNAL.CONFIG, body);
  });

  it('catalog(source) GETs the catalog filtered by source', async () => {
    await signalApi.catalog('cloudwatch');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.CATALOG, {
      params: { source: 'cloudwatch' },
    });
  });

  it('integrations() GETs the integrations registry', async () => {
    await signalApi.integrations();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.INTEGRATIONS);
  });

  it('updateIntegration(key, body) PUTs the named integration', async () => {
    const body = { enabled: true };
    await signalApi.updateIntegration('cloudwatch', body);
    expect(apiClient.put).toHaveBeenCalledWith(SIGNAL.INTEGRATION('cloudwatch'), body);
  });

  it('integrationSetup(key) GETs the setup snippet', async () => {
    await signalApi.integrationSetup('cloudwatch');
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.INTEGRATION_SETUP('cloudwatch'));
  });

  it('testIntegration(key) POSTs a signed test event', async () => {
    await signalApi.testIntegration('cloudwatch');
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.INTEGRATION_TEST('cloudwatch'));
  });

  it('delivery() GETs the delivery routing config', async () => {
    await signalApi.delivery();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.DELIVERY);
  });

  it('putDelivery() PUTs the delivery routing config', async () => {
    const body = { jira_project: 'SIG', slack_channel: '#incidents' };
    await signalApi.putDelivery(body);
    expect(apiClient.put).toHaveBeenCalledWith(SIGNAL.DELIVERY, body);
  });

  it('awsStack() GETs the AWS onboarding artifacts', async () => {
    await signalApi.awsStack();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.AWS_STACK);
  });

  it('scenarios() GETs the scenario catalog', async () => {
    await signalApi.scenarios();
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.SCENARIOS);
  });

  it('runScenario(name, speed) POSTs with speed as a query param and no body', async () => {
    await signalApi.runScenario('db-saturation', 2);
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.RUN_SCENARIO('db-saturation'), null, {
      params: { speed: 2 },
    });
  });

  it('propagates a rejected request as a thrown error', async () => {
    apiClient.get.mockRejectedValue(new Error('network down'));
    await expect(signalApi.overview()).rejects.toThrow('network down');
  });
});
