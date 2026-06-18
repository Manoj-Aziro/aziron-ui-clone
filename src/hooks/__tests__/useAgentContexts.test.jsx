import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({
  getAgentContexts: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getAgentContexts: (...args) => mocks.getAgentContexts(...args),
}));

vi.mock('@/constants', () => ({
  AGENT_CONTEXTS: 'agentContexts',
}));

import { useAgentContexts } from '../useAgentContexts';

const makeWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('useAgentContexts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty sources and does not fetch when agentId is missing', async () => {
    const { result } = renderHook(() => useAgentContexts(null), {
      wrapper: makeWrapper(),
    });

    expect(result.current.sources).toEqual([]);
    expect(mocks.getAgentContexts).not.toHaveBeenCalled();
  });

  it('builds an uploaded-files source from response.data.data', async () => {
    mocks.getAgentContexts.mockResolvedValue({
      data: {
        data: {
          uploaded_files: [
            { id: 'f1', name: 'report.pdf', file_type: 'application/pdf', size: 100 },
            { id: 'f2', name: 'data.csv', file_type: 'text/csv', size: 50 },
          ],
        },
      },
    });

    const { result } = renderHook(() => useAgentContexts('agent-1'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.sources.length).toBe(1));

    const source = result.current.sources[0];
    expect(source).toMatchObject({ id: 'uploaded', label: 'Uploaded Files', kind: 'uploaded' });
    expect(source.files).toEqual([
      {
        id: 'f1',
        name: 'report.pdf',
        type: 'application/pdf',
        size: 100,
        extension: 'pdf',
        sourceId: 'uploaded',
        thumbnailContent: null,
        thumbnailMime: 'image/jpeg',
      },
      {
        id: 'f2',
        name: 'data.csv',
        type: 'text/csv',
        size: 50,
        extension: 'csv',
        sourceId: 'uploaded',
        thumbnailContent: null,
        thumbnailMime: 'image/jpeg',
      },
    ]);
  });

  it('builds vectordb sources and drops empty ones, falling back to response.data', async () => {
    mocks.getAgentContexts.mockResolvedValue({
      data: {
        uploaded_files: [],
        vector_dbs: [
          { id: 'v1', name: 'Knowledge', files: [{ id: 'k1', name: 'kb.txt' }] },
          { id: 'v2', name: 'Empty', files: [] },
          { id: 'v3' },
        ],
      },
    });

    const { result } = renderHook(() => useAgentContexts('agent-2', 'conv-1'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.sources.length).toBe(1));

    const source = result.current.sources[0];
    expect(source).toMatchObject({ id: 'v1', label: 'Knowledge', kind: 'vectordb' });
    expect(source.files[0]).toMatchObject({ id: 'k1', sourceId: 'v1', extension: 'txt' });
    expect(mocks.getAgentContexts).toHaveBeenCalledWith('agent-2', 'conv-1', expect.anything());
  });

  it('derives extension from mime type when filename has none and labels default values', async () => {
    mocks.getAgentContexts.mockResolvedValue({
      data: {
        data: {
          uploaded_files: [
            { id: 'a', file_type: 'application/vnd.openxmlformats spreadsheet' },
            { id: 'b', type: 'image/png' },
            { id: 'c', name: 'note', file_type: 'word' },
          ],
          vector_dbs: [{ id: 'vx', files: [{ id: 'z', type: 'application/octet-stream' }] }],
        },
      },
    });

    const { result } = renderHook(() => useAgentContexts('agent-3'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.sources.length).toBe(2));

    const uploadedFiles = result.current.sources[0].files;
    expect(uploadedFiles[0]).toMatchObject({ name: 'Untitled', extension: 'xlsx' });
    expect(uploadedFiles[1]).toMatchObject({ extension: 'png' });
    expect(uploadedFiles[2]).toMatchObject({ extension: 'docx' });
    // vectordb source labels default to "Vector DB" when name is missing
    expect(result.current.sources[1].label).toBe('Vector DB');
  });

  it('normalizes thumbnail_content and thumbnail_mime_type into file objects', async () => {
    mocks.getAgentContexts.mockResolvedValue({
      data: {
        data: {
          uploaded_files: [
            {
              id: 't1',
              name: 'screenshot.png',
              file_type: 'image/png',
              size: 200,
              thumbnail_content: 'base64data',
              thumbnail_mime_type: 'image/png',
            },
            {
              id: 't2',
              name: 'doc.pdf',
              file_type: 'application/pdf',
              size: 300,
            },
          ],
        },
      },
    });

    const { result } = renderHook(() => useAgentContexts('agent-thumb'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.sources.length).toBe(1));

    const files = result.current.sources[0].files;
    expect(files[0]).toMatchObject({
      id: 't1',
      thumbnailContent: 'base64data',
      thumbnailMime: 'image/png',
    });
    expect(files[1]).toMatchObject({
      id: 't2',
      thumbnailContent: null,
      thumbnailMime: 'image/jpeg',
    });
  });

  it('returns empty sources when data is an empty object', async () => {
    mocks.getAgentContexts.mockResolvedValue({ data: {} });

    const { result } = renderHook(() => useAgentContexts('agent-4'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.sources).toEqual([]);
  });

  it('surfaces an error when the query rejects', async () => {
    mocks.getAgentContexts.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useAgentContexts('agent-5'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.sources).toEqual([]);
    expect(typeof result.current.refetch).toBe('function');
  });
});
