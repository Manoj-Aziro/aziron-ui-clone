import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({
  getVectorDatabases: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getVectorDatabases: (...args) => mocks.getVectorDatabases(...args),
}));

vi.mock('@/constants', () => ({
  KHUB_RESOURCES: 'khubResources',
}));

import { useKnowledgeHub } from '../useKnowledgeHub';

const makeWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe('useKnowledgeHub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts in loading state and exposes default errorMessage', () => {
    mocks.getVectorDatabases.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useKnowledgeHub(), { wrapper: makeWrapper() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.knowledgeHub).toEqual([]);
    expect(result.current.errorMessage).toBe('Unable to load knowledge hub');
  });

  it('returns data from response.data.data array', async () => {
    mocks.getVectorDatabases.mockResolvedValue({
      data: { data: [{ id: 'k1' }, { id: 'k2' }] },
    });
    const { result } = renderHook(() => useKnowledgeHub(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.knowledgeHub).toEqual([{ id: 'k1' }, { id: 'k2' }]);
    expect(result.current.error).toBeNull();
  });

  it('falls back to response.data when it is an array', async () => {
    mocks.getVectorDatabases.mockResolvedValue({ data: [{ id: 'x' }] });
    const { result } = renderHook(() => useKnowledgeHub(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.knowledgeHub).toEqual([{ id: 'x' }]);
  });

  it('returns [] when payload is neither shape', async () => {
    mocks.getVectorDatabases.mockResolvedValue({ data: { something: true } });
    const { result } = renderHook(() => useKnowledgeHub(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.knowledgeHub).toEqual([]);
  });

  it('returns [] when response is null', async () => {
    mocks.getVectorDatabases.mockResolvedValue(null);
    const { result } = renderHook(() => useKnowledgeHub(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.knowledgeHub).toEqual([]);
  });

  it('surfaces the error and its message on failure', async () => {
    mocks.getVectorDatabases.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useKnowledgeHub(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.error.message).toBe('boom');
    expect(result.current.errorMessage).toBe('boom');
    expect(result.current.knowledgeHub).toEqual([]);
  });
});
