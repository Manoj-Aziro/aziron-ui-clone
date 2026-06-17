import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the service the hook depends on.
vi.mock('@/services/apiService', () => ({
  getAgentContexts: vi.fn(),
}));

import { getAgentContexts } from '@/services/apiService';
import { useAgentContexts } from '@/hooks/useAgentContexts';

// A fresh QueryClient per test, configured so failures don't retry (keeps the
// error path fast/deterministic) and queries are GC'd quickly.
function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  const Wrapper = ({ children }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

describe('useAgentContexts', () => {
  beforeEach(() => {
    getAgentContexts.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not fetch when agentId is falsy (query disabled)', async () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts(null), { wrapper: Wrapper });

    expect(getAgentContexts).not.toHaveBeenCalled();
    expect(result.current.sources).toEqual([]);
    expect(result.current.error).toBeNull();
    expect(typeof result.current.refetch).toBe('function');
  });

  it('builds normalized sources from uploaded_files and vector_dbs', async () => {
    getAgentContexts.mockResolvedValue({
      data: {
        data: {
          uploaded_files: [
            { id: 'u1', name: 'report.PDF', file_type: 'application/pdf', size: 100 },
            { id: 'u2', name: 'notes', type: 'text/plain' },
          ],
          vector_dbs: [
            {
              id: 'vdb-1',
              name: 'Knowledge Base',
              files: [{ id: 'f1', name: 'data.csv', file_type: 'text/csv', size: 50 }],
            },
            // vector db with no files should be dropped.
            { id: 'vdb-2', name: 'Empty DB', files: [] },
            // vector db with non-array files -> treated as empty -> dropped.
            { id: 'vdb-3', name: 'Bad DB', files: 'nope' },
            // vector db without a name -> label falls back to 'Vector DB'.
            { id: 'vdb-4', files: [{ id: 'f4', name: 'x.txt' }] },
          ],
        },
      },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-1', 'conv-1'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(result.current.sources.length).toBe(3));

    const [uploaded, vdb, namelessVdb] = result.current.sources;

    expect(getAgentContexts).toHaveBeenCalledWith(
      'agent-1',
      'conv-1',
      expect.anything(),
    );

    // Uploaded source.
    expect(uploaded).toMatchObject({
      id: 'uploaded',
      label: 'Uploaded Files',
      kind: 'uploaded',
    });
    expect(uploaded.files[0]).toMatchObject({
      id: 'u1',
      name: 'report.PDF',
      type: 'application/pdf',
      size: 100,
      extension: 'pdf', // derived from name, lowercased
      sourceId: 'uploaded',
    });
    // No extension in name -> derived from type ('text/plain' -> 'txt').
    expect(uploaded.files[1]).toMatchObject({
      id: 'u2',
      name: 'notes',
      type: 'text/plain',
      extension: 'txt',
      size: 0,
      sourceId: 'uploaded',
    });

    // Vector DB source (the empty one is filtered out).
    expect(vdb).toMatchObject({
      id: 'vdb-1',
      label: 'Knowledge Base',
      kind: 'vectordb',
    });
    expect(vdb.files[0]).toMatchObject({
      id: 'f1',
      name: 'data.csv',
      extension: 'csv',
      sourceId: 'vdb-1',
    });

    // Nameless vector DB falls back to the default label.
    expect(namelessVdb).toMatchObject({
      id: 'vdb-4',
      label: 'Vector DB',
      kind: 'vectordb',
    });
    expect(namelessVdb.files[0]).toMatchObject({ id: 'f4', sourceId: 'vdb-4' });
    expect(result.current.error).toBeNull();
  });

  it('returns empty sources when payload has no files', async () => {
    getAgentContexts.mockResolvedValue({
      data: { data: { uploaded_files: [], vector_dbs: [] } },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-2'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.sources).toEqual([]);
    expect(getAgentContexts).toHaveBeenCalledWith('agent-2', null, expect.anything());
  });

  it('falls back to response.data when nested .data.data is absent', async () => {
    getAgentContexts.mockResolvedValue({
      data: {
        uploaded_files: [{ id: 'x', name: 'pic.jpeg', file_type: 'image/jpeg' }],
        // vector_dbs intentionally not an array -> treated as empty.
        vector_dbs: null,
      },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-3'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.sources.length).toBe(1));
    expect(result.current.sources[0].files[0]).toMatchObject({
      id: 'x',
      name: 'pic.jpeg',
      extension: 'jpeg', // matched from name regex
      sourceId: 'uploaded',
    });
  });

  it('defaults to empty object when response has neither data nor data.data', async () => {
    getAgentContexts.mockResolvedValue({});

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-4'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.sources).toEqual([]);
  });

  it('exposes the error when the service rejects', async () => {
    const boom = new Error('network down');
    getAgentContexts.mockRejectedValue(boom);

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-5'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.error).toBe(boom);
    expect(result.current.sources).toEqual([]);
  });

  it('derives extensions for a variety of mime/type labels and untitled names', async () => {
    getAgentContexts.mockResolvedValue({
      data: {
        data: {
          uploaded_files: [
            // no name -> 'Untitled', extension from type
            { id: 'a', file_type: 'application/vnd.ms-excel' }, // excel -> xlsx
            { id: 'b', type: 'xls' }, // xls -> xlsx
            { id: 'c', type: 'application/msword' }, // word -> docx
            { id: 'd', type: 'doc' }, // doc -> doc
            { id: 'e', type: 'image/png' }, // png -> png
            { id: 'f', type: 'unknownthing' }, // falls through to type string
            { id: 'g' }, // no name, no type -> 'file'
            { id: 'h', name: 'archive.tar.gz' }, // name regex -> gz
            { id: 'i', type: 'spreadsheet' }, // spreadsheet -> xlsx
            { id: 'j', type: 'application/pdf' }, // pdf via type (no name)
            { id: 'k', type: 'image/jpg' }, // jpg via type (no name)
          ],
        },
      },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-6'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.sources.length).toBe(1));
    const files = result.current.sources[0].files;
    const byId = Object.fromEntries(files.map((f) => [f.id, f]));

    expect(byId.a.extension).toBe('xlsx');
    expect(byId.a.name).toBe('Untitled');
    expect(byId.b.extension).toBe('xlsx');
    expect(byId.c.extension).toBe('docx');
    expect(byId.d.extension).toBe('doc');
    expect(byId.e.extension).toBe('png');
    expect(byId.f.extension).toBe('unknownthing');
    expect(byId.g.extension).toBe('file');
    expect(byId.h.extension).toBe('gz');
    expect(byId.i.extension).toBe('xlsx');
    expect(byId.j.extension).toBe('pdf');
    expect(byId.k.extension).toBe('jpg');
  });

  it('refetch triggers another service call', async () => {
    getAgentContexts.mockResolvedValue({
      data: { data: { uploaded_files: [], vector_dbs: [] } },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentContexts('agent-7'), {
      wrapper: Wrapper,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(getAgentContexts).toHaveBeenCalledTimes(1);

    await result.current.refetch();

    expect(getAgentContexts).toHaveBeenCalledTimes(2);
  });
});
