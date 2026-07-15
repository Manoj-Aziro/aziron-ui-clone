import apiClient, { authFetch } from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { getSignalBackendBaseUrl, joinBackendUrl } from '@/lib/backendUrl';

const SIGNAL = API_ENDPOINTS.SIGNAL;

const appendQuery = (path, params = {}) => {
  const url = new URL(joinBackendUrl(path, getSignalBackendBaseUrl()));
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
};

const parseSseBlock = (block) => {
  const message = { id: '', event: 'message', data: [] };
  block.split(/\r?\n/).forEach((line) => {
    if (!line || line.startsWith(':')) return;
    const separator = line.indexOf(':');
    const field = separator === -1 ? line : line.slice(0, separator);
    const value = separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'id') message.id = value;
    if (field === 'event') message.event = value;
    if (field === 'data') message.data.push(value);
  });
  return { ...message, data: message.data.join('\n') };
};

const consumeEventStream = async (response, handlers = {}) => {
  if (!response.ok) {
    throw new Error(`Signal event stream failed (${response.status})`);
  }
  if (!response.body?.getReader) {
    throw new Error('Signal event stream is unavailable in this browser');
  }

  handlers.onOpen?.();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || '';

    blocks.forEach((block) => {
      const message = parseSseBlock(block);
      if (message.id) handlers.onCursor?.(message.id);
      if (!message.data || (message.event !== 'signal.event' && message.event !== 'message')) {
        return;
      }
      try {
        handlers.onEvent?.(JSON.parse(message.data), message.id);
      } catch {
        handlers.onMalformedEvent?.(message.data);
      }
    });

    if (done) return;
  }
};

// signalApi — thin wrapper over the shared axios instance for the Aziron Signal
// (AIOps) micro-app. Every call is a relative path under `/signal/...`, proxied
// by the Aziron server (which mints the downstream JWT); the UI never calls the
// Go service directly. Each method returns `response.data`. Mirrors the object
// style of `pulseApiService`, but leans on apiClient directly (no bespoke
// request wrapper) so the axios interceptor handles 401/refresh + error shaping.
export const signalApi = {
  // Runtime identity and feature capabilities
  meta: async () => (await apiClient.get(SIGNAL.META)).data,

  // Overview
  overview: async (params = {}) => (await apiClient.get(SIGNAL.OVERVIEW, { params })).data,
  sourceHealth: async (params = {}) => (await apiClient.get(SIGNAL.SOURCE_HEALTH, { params })).data,

  // Events (params: limit, q, source, decision)
  events: async (params = {}) => (await apiClient.get(SIGNAL.EVENTS, { params })).data,
  event: async (id) => (await apiClient.get(SIGNAL.EVENT(id))).data,
  // Absolute URL for the authenticated fetch-based SSE client. The opaque
  // cursor is optional and is encoded as a query parameter for reconnects.
  streamUrl: (params = {}) => appendQuery(SIGNAL.STREAM, params),
  streamEvents: async (params = {}, handlers = {}) => {
    const response = await authFetch(appendQuery(SIGNAL.STREAM, params), {
      headers: { Accept: 'text/event-stream' },
      signal: handlers.signal,
    });
    return consumeEventStream(response, handlers);
  },

  // Incidents (params: state, q)
  incidents: async (params = {}) => (await apiClient.get(SIGNAL.INCIDENTS, { params })).data,
  incident: async (id) => (await apiClient.get(SIGNAL.INCIDENT(id))).data,
  declare: async (body) => (await apiClient.post(SIGNAL.DECLARE, body)).data,
  resolveIncident: async (id) => (await apiClient.post(SIGNAL.RESOLVE_INCIDENT(id))).data,
  overrideResolveIncident: async (id, reason) =>
    (await apiClient.post(SIGNAL.OVERRIDE_RESOLVE_INCIDENT(id), { reason })).data,
  reopenIncident: async (id, reason) =>
    (await apiClient.post(SIGNAL.REOPEN_INCIDENT(id), { reason })).data,
  // The backend derives the actor from the authenticated downstream JWT.
  ackIncident: async (id) => (await apiClient.post(SIGNAL.ACK_INCIDENT(id))).data,
  assignIncident: async (id, owner) =>
    (await apiClient.post(SIGNAL.ASSIGN_INCIDENT(id), { owner })).data,
  addIncidentNote: async (id, text) =>
    (await apiClient.post(SIGNAL.INCIDENT_NOTES(id), { text })).data,
  addIncidentFeedback: async (id, kind, note = '') =>
    (await apiClient.post(SIGNAL.INCIDENT_FEEDBACK(id), { kind, note })).data,
  refreshIncidentEvidence: async (id) =>
    (await apiClient.post(SIGNAL.REFRESH_INCIDENT_EVIDENCE(id))).data,
  decisionPack: async (id) => (await apiClient.get(SIGNAL.DECISION_PACK(id))).data,
  refreshDecisionPack: async (id) => (await apiClient.post(SIGNAL.REFRESH_DECISION_PACK(id))).data,
  responsePlan: async (id) => (await apiClient.get(SIGNAL.RESPONSE_PLAN(id))).data,
  resolutionLearning: async (id) => (await apiClient.get(SIGNAL.RESOLUTION_LEARNING(id))).data,
  recordResolutionOutcome: async (id, body) =>
    (await apiClient.post(SIGNAL.RESOLUTION_LEARNING(id), body)).data,
  refreshResponsePlan: async (id) => (await apiClient.post(SIGNAL.REFRESH_RESPONSE_PLAN(id))).data,
  reviewResponseDecision: async (id, decisionId, disposition, note = '') =>
    (
      await apiClient.post(SIGNAL.REVIEW_RESPONSE_DECISION(id, decisionId), {
        disposition,
        note,
      })
    ).data,
  // Postmortems are protected product data. Retrieve them through the shared
  // authenticated client instead of exposing a plain browser navigation that
  // cannot attach the bearer token.
  postmortem: async (id) =>
    (
      await apiClient.get(SIGNAL.POSTMORTEM(id), {
        headers: { Accept: 'text/markdown' },
        responseType: 'text',
      })
    ).data,
  runAction: async (id, name, body) =>
    (await apiClient.post(SIGNAL.RUN_ACTION(id, name), body)).data,

  // Canonical service ownership / runbook catalog
  services: async (params = {}) => (await apiClient.get(SIGNAL.SERVICES, { params })).data,

  // Maintenance windows
  maintenance: async () => (await apiClient.get(SIGNAL.MAINTENANCE)).data,
  addMaintenance: async (body) => (await apiClient.post(SIGNAL.MAINTENANCE, body)).data,
  endMaintenance: async (id) => (await apiClient.post(SIGNAL.END_MAINTENANCE(id))).data,

  // Topology
  topology: async () => (await apiClient.get(SIGNAL.TOPOLOGY)).data,
  addEdge: async (body) => (await apiClient.post(SIGNAL.TOPOLOGY_EDGES, body)).data,

  // Correlation chains
  chains: async () => (await apiClient.get(SIGNAL.CHAINS)).data,
  upsertChain: async (body) => (await apiClient.post(SIGNAL.CHAINS, body)).data,
  updateChain: async (name, body) => (await apiClient.put(SIGNAL.CHAIN(name), body)).data,
  deleteChain: async (name) => (await apiClient.delete(SIGNAL.CHAIN(name))).data,

  // Hygiene
  hygiene: async () => (await apiClient.get(SIGNAL.HYGIENE)).data,

  // Config
  config: async () => (await apiClient.get(SIGNAL.CONFIG)).data,
  putConfig: async (body) => (await apiClient.put(SIGNAL.CONFIG, body)).data,

  // Incident-type catalog
  catalog: async (source) => (await apiClient.get(SIGNAL.CATALOG, { params: { source } })).data,

  // Integrations / sources
  integrations: async () => (await apiClient.get(SIGNAL.INTEGRATIONS)).data,
  updateIntegration: async (key, body) => (await apiClient.put(SIGNAL.INTEGRATION(key), body)).data,
  integrationSetup: async (key) => (await apiClient.get(SIGNAL.INTEGRATION_SETUP(key))).data,
  testIntegration: async (key) => (await apiClient.post(SIGNAL.INTEGRATION_TEST(key))).data,

  // Delivery routing
  delivery: async () => (await apiClient.get(SIGNAL.DELIVERY)).data,
  putDelivery: async (body) => (await apiClient.put(SIGNAL.DELIVERY, body)).data,

  // AWS onboarding stack
  awsStack: async () => (await apiClient.get(SIGNAL.AWS_STACK)).data,

  // Scenario fixtures
  scenarios: async () => (await apiClient.get(SIGNAL.SCENARIOS)).data,
  runScenario: async (name, speed) =>
    (await apiClient.post(SIGNAL.RUN_SCENARIO(name), null, { params: { speed } })).data,
};

export default signalApi;
