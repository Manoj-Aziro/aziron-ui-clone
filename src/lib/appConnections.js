import apiClient from '@/lib/apiClient';

const APP_CONNECTIONS_PATH = '/api/v1/app-connections';

export async function fetchAppConnections() {
  const res = await apiClient.get(APP_CONNECTIONS_PATH);
  return Array.isArray(res.data?.connections) ? res.data.connections : [];
}

export async function fetchAppConnectionProviders() {
  const res = await apiClient.get(`${APP_CONNECTIONS_PATH}/providers`);
  return Array.isArray(res.data?.providers) ? res.data.providers : [];
}

export async function fetchMicrosoftConnections() {
  const connections = await fetchAppConnections();
  return connections.filter((connection) => connection.provider === 'microsoft');
}

export async function startAppConnection(provider, options = {}) {
  const payload = {
    ...(options.returnPath ? { return_path: options.returnPath } : {}),
    ...(options.setup ? { setup: options.setup } : {}),
  };
  const res = await apiClient.post(`${APP_CONNECTIONS_PATH}/${provider}/start`, payload);
  const authUrl = res.data?.auth_url;
  if (!authUrl) {
    throw new Error(`Missing ${provider} auth URL`);
  }
  return authUrl;
}

export async function startMicrosoftConnection(options = {}) {
  return startAppConnection('microsoft', options);
}

export async function startGitHubConnection(options = {}) {
  return startAppConnection('github', options);
}

export async function connectAppConnection(provider, payload) {
  const res = await apiClient.post(`${APP_CONNECTIONS_PATH}/${provider}/connect`, payload);
  return res.data?.connection ?? null;
}

export async function fetchGitHubRepositories(connectionId) {
  const params = new URLSearchParams();
  if (connectionId) {
    params.set('connection_id', connectionId);
  }
  const query = params.toString();
  // Served by Pulse (decrypts the app-connection token from the shared DB + calls GitHub),
  // not aziron-server — which has no such route. Proxied via /api/v1/pulse/*.
  const res = await apiClient.get(
    `/api/v1/pulse/app-connections/github/repositories${query ? `?${query}` : ''}`
  );
  return Array.isArray(res.data?.repositories) ? res.data.repositories : [];
}

export async function refreshAppConnection(connectionId) {
  const res = await apiClient.post(
    `${APP_CONNECTIONS_PATH}/${encodeURIComponent(connectionId)}/refresh`
  );
  return res.data?.connection ?? null;
}

export async function deleteAppConnection(connectionId) {
  await apiClient.delete(`${APP_CONNECTIONS_PATH}/${encodeURIComponent(connectionId)}`);
}

export async function requestAppConnection(connectionId, payload) {
  const res = await apiClient.post(
    `${APP_CONNECTIONS_PATH}/${encodeURIComponent(connectionId)}/request`,
    payload
  );
  return res.data;
}
