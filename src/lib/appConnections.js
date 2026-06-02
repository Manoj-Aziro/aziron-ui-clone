import apiClient from '@/lib/apiClient';

export async function fetchMicrosoftConnections() {
  const res = await apiClient.get('/api/v1/app-connections');
  const connections = Array.isArray(res.data?.connections) ? res.data.connections : [];
  return connections.filter((connection) => connection.provider === 'microsoft');
}

export async function startMicrosoftConnection() {
  const res = await apiClient.post('/api/v1/app-connections/microsoft/start');
  const authUrl = res.data?.auth_url;
  if (!authUrl) {
    throw new Error('Missing Microsoft auth URL');
  }
  return authUrl;
}
