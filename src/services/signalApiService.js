import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

const SIGNAL = API_ENDPOINTS.SIGNAL;

// signalApi — thin wrapper over the shared axios instance for the Aziron Signal
// (AIOps) micro-app. Every call is a relative path under `/signal/...`, proxied
// by the Aziron server (which mints the downstream JWT); the UI never calls the
// Go service directly. Each method returns `response.data`. Mirrors the object
// style of `pulseApiService`, but leans on apiClient directly (no bespoke
// request wrapper) so the axios interceptor handles 401/refresh + error shaping.
export const signalApi = {
  // Overview
  overview: async () => (await apiClient.get(SIGNAL.OVERVIEW)).data,

  // Events (params: limit, q, source, decision)
  events: async (params = {}) => (await apiClient.get(SIGNAL.EVENTS, { params })).data,
  event: async (id) => (await apiClient.get(SIGNAL.EVENT(id))).data,

  // Incidents (params: state, q)
  incidents: async (params = {}) => (await apiClient.get(SIGNAL.INCIDENTS, { params })).data,
  incident: async (id) => (await apiClient.get(SIGNAL.INCIDENT(id))).data,
  declare: async (body) => (await apiClient.post(SIGNAL.DECLARE, body)).data,
  resolveIncident: async (id) => (await apiClient.post(SIGNAL.RESOLVE_INCIDENT(id))).data,
  ackIncident: async (id, body) => (await apiClient.post(SIGNAL.ACK_INCIDENT(id), body)).data,
  // Returns the path string for a postmortem link (not a request).
  postmortemUrl: (id) => SIGNAL.POSTMORTEM(id),
  runAction: async (id, name, body) =>
    (await apiClient.post(SIGNAL.RUN_ACTION(id, name), body)).data,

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
