import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the service module the hook depends on.
vi.mock('@/services/insuranceGmiService', () => ({
  fetchActivePolicyDetails: vi.fn(),
  fetchAgentConfig: vi.fn(),
  fetchEnrollmentPrefill: vi.fn(),
  fetchMyEnrollment: vi.fn(),
  fetchPendingEnrollmentStatus: vi.fn(),
  transformPremiumData: vi.fn(),
}));

import {
  fetchActivePolicyDetails,
  fetchAgentConfig,
  fetchEnrollmentPrefill,
  fetchMyEnrollment,
  fetchPendingEnrollmentStatus,
  transformPremiumData,
} from '@/services/insuranceGmiService';

import {
  GMI_POLICY_QUERY_KEY,
  GMI_ENROLLMENT_PREFILL_QUERY_KEY,
  GMI_PENDING_ENROLLMENT_QUERY_KEY,
  GMI_MY_ENROLLMENT_QUERY_KEY,
  GMI_AGENT_CONFIG_QUERY_KEY,
  useActivePolicyDetails,
  useCoverageOptions,
  useAgeGroups,
  useEnrollmentPrefill,
  usePendingEnrollmentStatus,
  useMyEnrollment,
  useAgentConfig,
} from '@/hooks/useInsuranceGmiPolicy';

// Fresh QueryClient per test. The hooks hard-code `retry: 1`/`retry: 2` which
// overrides any default `retry`, so we set retryDelay: 0 to make error paths
// settle near-instantly instead of using exponential backoff.
function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retryDelay: 0, gcTime: 0 },
    },
  });
  const Wrapper = ({ children }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GMI query keys', () => {
  it('exports the documented, stable query keys', () => {
    expect(GMI_POLICY_QUERY_KEY).toEqual(['gmi', 'policy', 'active-details']);
    expect(GMI_ENROLLMENT_PREFILL_QUERY_KEY).toEqual(['gmi', 'enrollment', 'prefill']);
    expect(GMI_PENDING_ENROLLMENT_QUERY_KEY).toEqual(['gmi', 'user', 'pending-enrollment']);
    expect(GMI_MY_ENROLLMENT_QUERY_KEY).toEqual(['gmi', 'user', 'my-enrollment']);
    expect(GMI_AGENT_CONFIG_QUERY_KEY).toEqual(['gmi', 'agent-config']);
  });
});

describe('useActivePolicyDetails', () => {
  it('transforms response.data when the API returns a wrapped payload', async () => {
    const raw = { age_groups: [], premiums: [] };
    const transformed = { coverageOptions: [{ id: 1 }], ageGroups: [{ id: 'a' }] };
    fetchActivePolicyDetails.mockResolvedValue({ data: raw });
    transformPremiumData.mockReturnValue(transformed);

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useActivePolicyDetails(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(fetchActivePolicyDetails).toHaveBeenCalledTimes(1);
    expect(transformPremiumData).toHaveBeenCalledWith(raw);
    expect(result.current.data).toEqual(transformed);
  });

  it('falls back to the raw response when there is no .data field', async () => {
    const raw = { policy: 'unwrapped' };
    fetchActivePolicyDetails.mockResolvedValue(raw);
    transformPremiumData.mockReturnValue({ ok: true });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useActivePolicyDetails(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(transformPremiumData).toHaveBeenCalledWith(raw);
  });

  it('does not fetch when enabled is false', () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(
      () => useActivePolicyDetails({ enabled: false }),
      { wrapper: Wrapper },
    );

    expect(fetchActivePolicyDetails).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('surfaces an error when the query function rejects', async () => {
    fetchActivePolicyDetails.mockRejectedValue(new Error('boom'));

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useActivePolicyDetails(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 });
    expect(result.current.error).toBeInstanceOf(Error);
  });

  it('passes extra queryOptions through to useQuery', async () => {
    fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    transformPremiumData.mockReturnValue({});

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(
      () => useActivePolicyDetails({ enabled: true, retry: 0 }),
      { wrapper: Wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchActivePolicyDetails).toHaveBeenCalled();
  });
});

describe('useCoverageOptions', () => {
  it('returns coverageOptions from the transformed data', async () => {
    const coverageOptions = [{ id: 'c1' }, { id: 'c2' }];
    fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    transformPremiumData.mockReturnValue({ coverageOptions });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useCoverageOptions(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(coverageOptions);
  });

  it('defaults to an empty array before data arrives / when missing', () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(
      () => useCoverageOptions({ enabled: false }),
      { wrapper: Wrapper },
    );
    expect(result.current.data).toEqual([]);
  });

  it('defaults to an empty array when transformed data has no coverageOptions', async () => {
    fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    transformPremiumData.mockReturnValue({ ageGroups: [] });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useCoverageOptions(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });
});

describe('useAgeGroups', () => {
  it('returns ageGroups from the transformed data', async () => {
    const ageGroups = [{ id: '18-25' }];
    fetchActivePolicyDetails.mockResolvedValue({ data: {} });
    transformPremiumData.mockReturnValue({ ageGroups });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgeGroups(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(ageGroups);
  });

  it('defaults to an empty array when ageGroups missing', () => {
    const { Wrapper } = makeWrapper();
    const { result } = renderHook(
      () => useAgeGroups({ enabled: false }),
      { wrapper: Wrapper },
    );
    expect(result.current.data).toEqual([]);
  });
});

describe('useEnrollmentPrefill', () => {
  it('returns response.data on success', async () => {
    fetchEnrollmentPrefill.mockResolvedValue({ data: { name: 'Bob' } });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useEnrollmentPrefill(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ name: 'Bob' });
  });

  it('falls back to the raw response when no .data', async () => {
    fetchEnrollmentPrefill.mockResolvedValue({ name: 'Raw' });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useEnrollmentPrefill(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ name: 'Raw' });
  });

  it('does not fetch when disabled', () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useEnrollmentPrefill({ enabled: false }), { wrapper: Wrapper });
    expect(fetchEnrollmentPrefill).not.toHaveBeenCalled();
  });
});

describe('usePendingEnrollmentStatus', () => {
  it('returns response.data on success', async () => {
    fetchPendingEnrollmentStatus.mockResolvedValue({
      data: { pending_enrollment: true, enrollment_id: 'e1' },
    });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => usePendingEnrollmentStatus(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ pending_enrollment: true, enrollment_id: 'e1' });
  });

  it('falls back to raw response when no .data', async () => {
    fetchPendingEnrollmentStatus.mockResolvedValue({ pending_enrollment: false });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => usePendingEnrollmentStatus(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ pending_enrollment: false });
  });

  it('does not fetch when disabled', () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => usePendingEnrollmentStatus({ enabled: false }), { wrapper: Wrapper });
    expect(fetchPendingEnrollmentStatus).not.toHaveBeenCalled();
  });
});

describe('useMyEnrollment', () => {
  it('returns response.data on success', async () => {
    fetchMyEnrollment.mockResolvedValue({ data: { id: 'enr-1' } });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMyEnrollment(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ id: 'enr-1' });
  });

  it('falls back to raw response when no .data', async () => {
    fetchMyEnrollment.mockResolvedValue({ id: 'raw-enr' });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useMyEnrollment(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ id: 'raw-enr' });
  });

  it('does not fetch when disabled', () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useMyEnrollment({ enabled: false }), { wrapper: Wrapper });
    expect(fetchMyEnrollment).not.toHaveBeenCalled();
  });
});

describe('useAgentConfig', () => {
  it('returns response.data on success', async () => {
    fetchAgentConfig.mockResolvedValue({ data: { agent_id: 'agent-9' } });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentConfig(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ agent_id: 'agent-9' });
  });

  it('falls back to raw response when no .data', async () => {
    fetchAgentConfig.mockResolvedValue({ agent_id: 'raw-agent' });

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentConfig(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ agent_id: 'raw-agent' });
  });

  it('surfaces an error when fetchAgentConfig rejects', async () => {
    fetchAgentConfig.mockRejectedValue(new Error('cfg-fail'));

    const { Wrapper } = makeWrapper();
    const { result } = renderHook(() => useAgentConfig(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 });
    expect(result.current.error).toBeInstanceOf(Error);
  });

  it('does not fetch when disabled', () => {
    const { Wrapper } = makeWrapper();
    renderHook(() => useAgentConfig({ enabled: false }), { wrapper: Wrapper });
    expect(fetchAgentConfig).not.toHaveBeenCalled();
  });
});
