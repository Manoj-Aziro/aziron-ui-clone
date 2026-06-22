import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAgentContexts } from '@/services/apiService';
import { AGENT_CONTEXTS } from '@/constants';

const getExtension = (name = '', type = '') => {
  const fromName = name?.match(/\.([a-z0-9]+)(?:\?.*)?$/i)?.[1];
  if (fromName) return fromName.toLowerCase();
  // Fall back to a sensible extension derived from the mime type / file_type label.
  const t = (type || '').toLowerCase();
  if (t.includes('pdf')) return 'pdf';
  if (t.includes('csv')) return 'csv';
  if (t.includes('spreadsheet') || t.includes('excel') || t === 'xls' || t === 'xlsx')
    return 'xlsx';
  if (t.includes('word') || t === 'docx') return 'docx';
  if (t === 'doc') return 'doc';
  if (t.includes('png')) return 'png';
  if (t.includes('jpeg') || t.includes('jpg')) return 'jpg';
  if (t.includes('plain') || t === 'txt') return 'txt';
  return t || 'file';
};

const normalizeFile = (raw, sourceId) => ({
  id: raw?.id,
  name: raw?.name ?? 'Untitled',
  type: raw?.file_type ?? raw?.type ?? '',
  size: raw?.size ?? 0,
  extension: getExtension(raw?.name, raw?.file_type ?? raw?.type),
  sourceId,
  thumbnailContent: raw?.thumbnail_content ?? null,
  thumbnailMime: raw?.thumbnail_mime_type ?? 'image/jpeg',
});

/**
 * Builds the normalized list of context sources for an agent. Each source holds
 * its own file list; empty sources are dropped so the UI can default to the
 * first non-empty source. Shape:
 *   [{ id, label, kind: 'uploaded' | 'vectordb', files: [...] }]
 */
function buildSources(payload) {
  const data = payload ?? {};
  const sources = [];

  const uploaded = Array.isArray(data.uploaded_files) ? data.uploaded_files : [];
  if (uploaded.length > 0) {
    sources.push({
      id: 'uploaded',
      label: 'Uploaded Files',
      kind: 'uploaded',
      files: uploaded.map((f) => normalizeFile(f, 'uploaded')),
    });
  }

  const vectorDbs = Array.isArray(data.vector_dbs) ? data.vector_dbs : [];
  vectorDbs.forEach((vdb) => {
    const files = Array.isArray(vdb?.files) ? vdb.files : [];
    if (files.length === 0) return;
    sources.push({
      id: vdb.id,
      label: vdb.name ?? 'Vector DB',
      kind: 'vectordb',
      files: files.map((f) => normalizeFile(f, vdb.id)),
    });
  });

  return sources;
}

export function useAgentContexts(agentId, conversationId = null) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [AGENT_CONTEXTS, agentId, conversationId ?? null],
    queryFn: async ({ signal }) => {
      const response = await getAgentContexts(agentId, conversationId, signal);
      return response?.data?.data ?? response?.data ?? {};
    },
    enabled: Boolean(agentId),
    staleTime: 60_000,
  });

  const sources = useMemo(() => buildSources(data), [data]);

  return { sources, isLoading, error, refetch };
}
