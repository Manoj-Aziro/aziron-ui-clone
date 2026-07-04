import { beforeEach, describe, expect, it, vi } from 'vitest';

// Real API_ENDPOINTS.SIGNAL is used (not mocked) so this test also guards against
// constants.js drifting out of sync with the paths signalApiService expects.
const apiClient = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClient }));

import { signalApi } from '../signalApiService';
import { API_ENDPOINTS } from '@/constants';

const SIGNAL = API_ENDPOINTS.SIGNAL;

describe('signalApiService', () => {
  beforeEach(() => {
    apiClient.get.mockReset().mockResolvedValue({ data: { ok: 'get' } });
    apiClient.post.mockReset().mockResolvedValue({ data: { ok: 'post' } });
    apiClient.put.mockReset().mockResolvedValue({ data: { ok: 'put' } });
    apiClient.delete.mockReset().mockResolvedValue({ data: { ok: 'delete' } });
  });

  it('overview() GETs the overview endpoint and returns response.data', async () => {
    apiClient.get.mockResolvedValue({ data: { incidents: 1 } });
    await expect(signalApi.overview()).resolves.toEqual({ incidents: 1 });
    expect(apiClient.get).toHaveBeenCalledWith(SIGNAL.OVERVIEW);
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

  it('ackIncident(id, body) POSTs to the ack endpoint', async () => {
    await signalApi.ackIncident('INC-1', { by: 'a@b.com' });
    expect(apiClient.post).toHaveBeenCalledWith(SIGNAL.ACK_INCIDENT('INC-1'), { by: 'a@b.com' });
  });

  it('postmortemUrl(id) returns the path string without making a request', () => {
    expect(signalApi.postmortemUrl('INC-1')).toBe(SIGNAL.POSTMORTEM('INC-1'));
    expect(apiClient.get).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();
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
