import { getValidAccessToken } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';

export async function deleteProjectDocument(projectId, documentId) {
  const token = await getValidAccessToken();
  const baseUrl = getBackendBaseUrl();
  const res = await fetch(`${baseUrl}/api/v1/ar/projects/${projectId}/documents/${documentId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Delete failed (${res.status})`);
  }
}

