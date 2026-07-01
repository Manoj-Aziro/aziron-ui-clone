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

const GITHUB_APP_PATH = '/api/v1/github-app';

// Starts GitHub's app-manifest creation flow. Returns { post_url, manifest, state };
// the caller auto-submits a hidden form POSTing `manifest` to post_url (github.com).
export async function startGitHubAppManifest(options = {}) {
  const payload = options.returnPath ? { return_path: options.returnPath } : {};
  const res = await apiClient.post(`${GITHUB_APP_PATH}/manifest`, payload);
  if (!res.data?.post_url || !res.data?.manifest) {
    throw new Error('Missing GitHub App manifest params');
  }
  return res.data;
}

// Submits the manifest to GitHub via an auto-submitting form (full-page navigation).
export function submitGitHubAppManifest({ post_url, manifest }) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = post_url;
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'manifest';
  input.value = JSON.stringify(manifest);
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

// Returns ALL configured GitHub Apps (multiple supported). Each: app_id, app_slug, app_name,
// html_url, install_url, installed.
export async function getGitHubAppConfigs() {
  const res = await apiClient.get(`${GITHUB_APP_PATH}/config`);
  return Array.isArray(res.data?.apps) ? res.data.apps : [];
}

export async function removeGitHubApp(appId) {
  await apiClient.delete(`${GITHUB_APP_PATH}/${encodeURIComponent(appId)}`);
}

// The repositories the CURRENT user may link/index: the admin-selected installation repos across
// every installed GitHub App, filtered server-side to the user's access. This is the ONLY repo
// source the picker uses — repos not selected during app install never appear, and the app list is
// never exposed. githubConnectionRequired=true means the user must connect GitHub first.
export async function fetchAccessibleRepositories() {
  const res = await apiClient.get(`${GITHUB_APP_PATH}/accessible-repositories`);
  return {
    repositories: Array.isArray(res.data?.repositories) ? res.data.repositories : [],
    githubConnectionRequired: Boolean(res.data?.github_connection_required),
  };
}

// Repos a SPECIFIC installed GitHub App can access, already filtered server-side to the CURRENT
// user. Used by the admin-only GitHub App management card to show an app's accessible repos.
export async function fetchGitHubAppRepositories(appId) {
  const res = await apiClient.get(`${GITHUB_APP_PATH}/${encodeURIComponent(appId)}/repositories`);
  return {
    repositories: Array.isArray(res.data?.repositories) ? res.data.repositories : [],
    githubConnectionRequired: Boolean(res.data?.github_connection_required),
  };
}

const GERRIT_CONFIG_PATH = '/api/v1/gerrit-config';

// Returns the SINGLE Gerrit server config (or null when none is configured). Admin-only.
export async function getGerritConfig() {
  const res = await apiClient.get(`${GERRIT_CONFIG_PATH}/config`);
  return res.data?.config ?? null;
}

export async function saveGerritConfig(payload) {
  const res = await apiClient.post(`${GERRIT_CONFIG_PATH}/config`, payload);
  return res.data?.config ?? null;
}

export async function removeGerritConfig() {
  await apiClient.delete(`${GERRIT_CONFIG_PATH}/config`);
}

export async function testGerritConfig(payload) {
  const res = await apiClient.post(`${GERRIT_CONFIG_PATH}/test`, payload);
  return res.data;
}

// Installs the Gerrit "webhooks" plugin remote so the server posts patchset/comment events to Pulse.
// Registers with the stored bot account (which must hold the Gerrit webhooks capability). Admin-only.
export async function installGerritIntegration(payload) {
  const res = await apiClient.post(`${GERRIT_CONFIG_PATH}/install`, payload);
  return res.data;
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
