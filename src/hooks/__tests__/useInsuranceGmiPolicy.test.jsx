import { describe, expect, it, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({
  fetchActivePolicyDetails: vi.fn(),
  fetchAgentConfig: vi.fn(),
  fetchEnrollmentPrefill: vi.fn(),
  fetchMyEnrollment: vi.fn(),
  fetchPendingEnrollmentStatus: vi.fn(),
  transformPremiumData: vi.fn(),
}));

vi.mock('@/services/insuranceGmiService', () => ({
  fetchActivePolicyDetails: (...a) => mocks.fetchActivePolicyDetails(...a),
  fetchAgentConfig: (...a) => mocks.fetchAgentConfig(...a),
  fetchEnrollmentPrefill: (...a) => mocks.fetchEnrollmentPrefill(...a),
  fetchMyEnrollment: (...a) => mocks.fetchMyEnrollment(...a),
  fetchPendingEnrollmentStatus: (...a) => mocks.fetchPendingEnrollmentStatus(...a),
  transformPremiumData: (...a) => mocks.transformPremiumData(...a),
}));

import {
  useActivePolicyDetails,
  useCoverageOptions,
  useAgeGroups,
  useEnrollmentPrefill,
  usePendingEnrollmentStatus,
  useMyEnrollment,
  useAgentConfig,
  GMI_POLICY_QUERY_KEY,
  GMI_AGENT_CONFIG_QUERY_KEY,
} from '../useInsuranceGmiPolicy';

const makeWrapper = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

// pass retry:false through queryOptions so error tests fail fast (the hooks spread options last)
const noRetry = { retry: false };

describe('useInsuranceGmiPolicy query keys', () => {
  it('exposes stable query keys', () => {
    expect(GMI_POLICY_QUERY_KEY).toEqual(['gmi', 'policy', 'active-details']);
    expect(GMI_AGENT_CONFIG_QUERY_KEY).toEqual(['gmi', 'agent-config']);
  });
});

describe('useActivePolicyDetails', () => {
  beforeEach(() => vi.clearAllMocks());

  it('transforms the response.data envelope', async () => {
    mocks.fetchActivePolicyDetails.mockResolvedValue({ data: { raw: 1 } });
    mocks.transformPremiumData.mockReturnValue({
      coverageOptions: [{ id: 'c1' }],
      ageGroups: [{ id: 'g1' }],
    });

    const { result } = renderHook(() => useActivePolicyDetails(noRetry), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.transformPremiumData).toHaveBeenCalledWith({ raw: 1 });
    expect(result.current.data.coverageOptions).toHaveLength(1);
  });

  it('falls back to the bare response when no data envelope', async () => {
    mocks.fetchActivePolicyDetails.mockResolvedValue({ raw: 2 });
    mocks.transformPremiumData.mockReturnValue({ coverageOptions: [] });
    renderHook(() => useActivePolicyDetails(noRetry), { wrapper: makeWrapper() });
    await waitFor(() => expect(mocks.transformPremiumData).toHaveBeenCalledWith({ raw: 2 }));
  });

  it('does not run when disabled', () => {
    const { result } = renderHook(() => useActivePolicyDetails({ enabled: false }), {
      wrapper: makeWrapper(),
    });
    expect(result.current.fetchStatus).toBe('idle');
    expect(mocks.fetchActivePolicyDetails).not.toHaveBeenCalled();
  });

  it('surfaces an error', async () => {
    mocks.fetchActivePolicyDetails.mockRejectedValue(new Error('policy down'));
    const { result } = renderHook(() => useActivePolicyDetails(noRetry), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error.message).toBe('policy down');
  });
});

describe('useCoverageOptions / useAgeGroups derived hooks', () => {
  beforeEach(() => vi.clearAllMocks());

  it('useCoverageOptions returns the coverageOptions array', async () => {
    mocks.fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    mocks.transformPremiumData.mockReturnValue({ coverageOptions: [{ id: 'a' }, { id: 'b' }] });
    const { result } = renderHook(() => useCoverageOptions(noRetry), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('useCoverageOptions returns [] before data resolves', () => {
    const { result } = renderHook(() => useCoverageOptions({ enabled: false }), {
      wrapper: makeWrapper(),
    });
    expect(result.current.data).toEqual([]);
  });

  it('useAgeGroups returns the ageGroups array', async () => {
    mocks.fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    mocks.transformPremiumData.mockReturnValue({ ageGroups: [{ id: 'g1' }] });
    const { result } = renderHook(() => useAgeGroups(noRetry), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ id: 'g1' }]);
  });

  it('useAgeGroups returns [] when data missing the field', async () => {
    mocks.fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    mocks.transformPremiumData.mockReturnValue({});
    const { result } = renderHook(() => useAgeGroups(noRetry), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });
});

describe('useEnrollmentPrefill / usePendingEnrollmentStatus / useMyEnrollment / useAgentConfig', () => {
  beforeEach(() => vi.clearAllMocks());

  const cases = [
    ['useEnrollmentPrefill', () => useEnrollmentPrefill(noRetry), 'fetchEnrollmentPrefill'],
    [
      'usePendingEnrollmentStatus',
      () => usePendingEnrollmentStatus(noRetry),
      'fetchPendingEnrollmentStatus',
    ],
    ['useMyEnrollment', () => useMyEnrollment(noRetry), 'fetchMyEnrollment'],
    ['useAgentConfig', () => useAgentConfig(noRetry), 'fetchAgentConfig'],
  ];

  it.each(cases)('%s unwraps response.data', async (_name, hook, serviceFn) => {
    mocks[serviceFn].mockResolvedValue({ data: { ok: true } });
    const { result } = renderHook(hook, { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ ok: true });
  });

  it.each(cases)('%s falls back to the bare response', async (_name, hook, serviceFn) => {
    mocks[serviceFn].mockResolvedValue({ bare: true });
    const { result } = renderHook(hook, { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ bare: true });
  });

  it('respects enabled:false on useEnrollmentPrefill', () => {
    const { result } = renderHook(() => useEnrollmentPrefill({ enabled: false }), {
      wrapper: makeWrapper(),
    });
    expect(result.current.fetchStatus).toBe('idle');
    expect(mocks.fetchEnrollmentPrefill).not.toHaveBeenCalled();
  });

  it('surfaces an error from useAgentConfig', async () => {
    mocks.fetchAgentConfig.mockRejectedValue(new Error('config fail'));
    const { result } = renderHook(() => useAgentConfig(noRetry), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error.message).toBe('config fail');
  });
});
