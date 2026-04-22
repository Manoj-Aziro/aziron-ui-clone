import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { getAgents, getDiscoveryTools, getVectorDatabases, getVaults } from '@/services/apiService';
import { normalizeToolCategories } from '@/utils/dashboard-data';

import { useAgents } from '../useAgents';
import { useDiscoveryTools } from '../useDiscoveryTools';
import { useKnowledgeHub } from '../useKnowledgeHub';
import { useVaults } from '../useVaults';

vi.mock('@/services/apiService', () => ({
  getAgents: vi.fn(),
  getDiscoveryTools: vi.fn(),
  getVectorDatabases: vi.fn(),
  getVaults: vi.fn(),
}));

vi.mock('@/utils/dashboard-data', () => ({
  normalizeToolCategories: vi.fn(),
}));

describe('async data hooks', () => {
  it('useAgents prepends mock input/output nodes and loads API data', async () => {
    vi.mocked(getAgents).mockResolvedValue({
      data: [{ id: 'agent-1', name: 'Extractor' }],
    });

    const { result } = renderHook(() => useAgents());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.agents).toHaveLength(3);
    expect(result.current.agents[0]).toMatchObject({ id: 'mock-input', nodeType: 'input' });
    expect(result.current.agents[1]).toMatchObject({ id: 'mock-output', nodeType: 'output' });
    expect(result.current.agents[2]).toMatchObject({ id: 'agent-1' });
  });

  it('useAgents captures fetch failures', async () => {
    vi.mocked(getAgents).mockRejectedValue(new Error('agents down'));

    const { result } = renderHook(() => useAgents());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('agents down');
    expect(result.current.agents).toEqual([]);
  });

  it('useDiscoveryTools normalizes server categories', async () => {
    vi.mocked(getDiscoveryTools).mockResolvedValue({ data: { data: [{ id: 'raw' }] } });
    vi.mocked(normalizeToolCategories).mockReturnValue([{ id: 'normalized' }]);

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(normalizeToolCategories).toHaveBeenCalledWith([{ id: 'raw' }]);
    expect(result.current.toolCategories).toEqual([{ id: 'normalized' }]);
    expect(result.current.error).toBeNull();
  });

  it('useDiscoveryTools handles request errors', async () => {
    vi.mocked(getDiscoveryTools).mockRejectedValue(new Error('tools failed'));

    const { result } = renderHook(() => useDiscoveryTools());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('tools failed');
    expect(result.current.toolCategories).toEqual([]);
  });

  it('useKnowledgeHub accepts nested payload arrays and fallback arrays', async () => {
    vi.mocked(getVectorDatabases)
      .mockResolvedValueOnce({ data: { data: [{ id: 'nested' }] } })
      .mockResolvedValueOnce({ data: [{ id: 'flat' }] });

    const first = renderHook(() => useKnowledgeHub());
    await waitFor(() => {
      expect(first.result.current.isLoading).toBe(false);
    });
    expect(first.result.current.knowledgeHub).toEqual([{ id: 'nested' }]);

    const second = renderHook(() => useKnowledgeHub());
    await waitFor(() => {
      expect(second.result.current.isLoading).toBe(false);
    });
    expect(second.result.current.knowledgeHub).toEqual([{ id: 'flat' }]);
  });

  it('useKnowledgeHub handles errors', async () => {
    vi.mocked(getVectorDatabases).mockRejectedValue(new Error('kb failed'));

    const { result } = renderHook(() => useKnowledgeHub());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('kb failed');
    expect(result.current.knowledgeHub).toEqual([]);
  });

  it('useVaults loads env variables and supports refetch', async () => {
    vi.mocked(getVaults)
      .mockResolvedValueOnce({ data: { data: { env_variables: [{ key: 'A' }] } } })
      .mockResolvedValueOnce({ data: { data: { env_variables: [{ key: 'B' }] } } });

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.vaults).toEqual([{ key: 'A' }]);

    await result.current.refetch();

    await waitFor(() => {
      expect(result.current.vaults).toEqual([{ key: 'B' }]);
    });
  });

  it('useVaults reports API errors and normalizes non-array vault payloads', async () => {
    vi.mocked(getVaults)
      .mockResolvedValueOnce({ data: { data: { env_variables: { key: 'bad' } } } })
      .mockRejectedValueOnce(new Error('vaults failed'));

    const { result } = renderHook(() => useVaults());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.vaults).toEqual([]);

    await result.current.refetch();

    await waitFor(() => {
      expect(result.current.error).toBe('vaults failed');
    });
  });
});
