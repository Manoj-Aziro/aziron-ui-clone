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
  // Read-only pre-flight for one action: which mode the dispatch would take
  // (pulse | webhook | simulation) plus the live runtime probe results the
  // State-X pane renders before the operator approves. Same auth as the other
  // incident reads; unknown action names answer 404.
  preflight: async (id, action) => (await apiClient.get(SIGNAL.PREFLIGHT(id, action))).data,
  runAction: async (id, name, body) =>
    (await apiClient.post(SIGNAL.RUN_ACTION(id, name), body)).data,
  // The per-run execution transcript, proxied from the allowlisted runner so
  // the State X terminal pane can tail a live execution (rung 2).
  runLog: async (id, runId, offset = 0) =>
    (await apiClient.get(SIGNAL.RUN_LOG(id, runId), { params: { offset } })).data,
  // app_remediate per-operation approval — approve mints a single-use grant and
  // executes exactly that op; deny records the refusal. Both return the updated
  // incident.
  approveOp: async (id, runId, opId) =>
    (await apiClient.post(SIGNAL.OP_APPROVE(id, runId, opId))).data,
  denyOp: async (id, runId, opId) => (await apiClient.post(SIGNAL.OP_DENY(id, runId, opId))).data,
  // AUTO MODE (P6): abort an armed auto-remediation before its countdown fires;
  // the ledger is the audit trail of every arm/fire/abort/shadow decision.
  abortAutoMode: async (id) => (await apiClient.post(SIGNAL.AUTO_MODE_ABORT(id))).data,
  autoModeLedger: async () => (await apiClient.get(SIGNAL.AUTO_MODE_LEDGER)).data,
  // Runbook supply chain (P5.5): compile is the deterministic preview (which
  // sections become executable steps vs reference prose); publish attaches an
  // immutable version to a workstation.
  compileRunbook: async (markdown, source = 'workstation', ref = '') =>
    (await apiClient.post(SIGNAL.RUNBOOK_COMPILE, { markdown, source, ref })).data,
  publishWorkstationRunbook: async (workstationId, markdown) =>
    (await apiClient.post(SIGNAL.WORKSTATION_RUNBOOKS(workstationId), { markdown })).data,

  // Canonical service ownership / runbook catalog
  services: async (params = {}) => (await apiClient.get(SIGNAL.SERVICES, { params })).data,

  // Maintenance windows
  maintenance: async () => (await apiClient.get(SIGNAL.MAINTENANCE)).data,
  addMaintenance: async (body) => (await apiClient.post(SIGNAL.MAINTENANCE, body)).data,
  endMaintenance: async (id) => (await apiClient.post(SIGNAL.END_MAINTENANCE(id))).data,

  // Code intelligence — Atlas log-site catalog lookup for a service
  codesites: async (service, cls = '') =>
    (await apiClient.get(SIGNAL.CODESITES, { params: { service, ...(cls ? { class: cls } : {}) } }))
      .data,

  // Topology
  topology: async () => (await apiClient.get(SIGNAL.TOPOLOGY)).data,
  addEdge: async (body) => (await apiClient.post(SIGNAL.TOPOLOGY_EDGES, body)).data,

  // Correlation chains
  chains: async () => (await apiClient.get(SIGNAL.CHAINS)).data,
  upsertChain: async (body) => (await apiClient.post(SIGNAL.CHAINS, body)).data,
  updateChain: async (name, body) => (await apiClient.put(SIGNAL.CHAIN(name), body)).data,
  deleteChain: async (name) => (await apiClient.delete(SIGNAL.CHAIN(name))).data,

  // Deterministically discovered rules remain advisory until ratified here.
  proposals: async (params = {}) => (await apiClient.get(SIGNAL.PROPOSALS, { params })).data,
  refreshProposals: async () => (await apiClient.post(SIGNAL.REFRESH_PROPOSALS)).data,
  approveProposal: async (id) => (await apiClient.post(SIGNAL.APPROVE_PROPOSAL(id))).data,
  rejectProposal: async (id) => (await apiClient.post(SIGNAL.REJECT_PROPOSAL(id))).data,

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

  // Source instances (multi-workspace, PR5). Each source def carries an implicit
  // "default" instance plus any additional addressable instances.
  instances: async (key) => (await apiClient.get(SIGNAL.INSTANCES(key))).data,
  createInstance: async (key, body) => (await apiClient.post(SIGNAL.INSTANCES(key), body)).data,
  instance: async (key, instance) => (await apiClient.get(SIGNAL.INSTANCE(key, instance))).data,
  updateInstance: async (key, instance, body) =>
    (await apiClient.put(SIGNAL.INSTANCE(key, instance), body)).data,
  deleteInstance: async (key, instance) =>
    (await apiClient.delete(SIGNAL.INSTANCE(key, instance))).data,
  instanceSetup: async (key, instance) =>
    (await apiClient.get(SIGNAL.INSTANCE_SETUP(key, instance))).data,
  testInstance: async (key, instance) =>
    (await apiClient.post(SIGNAL.INSTANCE_TEST(key, instance))).data,

  // Workstations (multi-workstation, PR4/PR5). The list is the {workstations:[...]}
  // envelope (D8); callers read `.workstations`.
  workstations: async () => (await apiClient.get(SIGNAL.WORKSTATIONS)).data,
  createWorkstation: async (body) => (await apiClient.post(SIGNAL.WORKSTATIONS, body)).data,
  workstation: async (id) => (await apiClient.get(SIGNAL.WORKSTATION(id))).data,
  updateWorkstation: async (id, body) => (await apiClient.put(SIGNAL.WORKSTATION(id), body)).data,
  deleteWorkstation: async (id) => (await apiClient.delete(SIGNAL.WORKSTATION(id))).data,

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
