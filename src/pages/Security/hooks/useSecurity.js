import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { pulseApi } from '@/services/pulseApiService';

export const SECURITY_QUERY_KEY = ['pulse', 'security'];

export const LIVE_QUERY_OPTIONS = {
  staleTime: 15 * 1000,
  refetchInterval: 30 * 1000,
  refetchIntervalInBackground: false,
};

export const EMPTY_SECURITY_OVERVIEW = {
  severity_counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
  new_counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
  open_findings: 0,
  scans: 0,
  repositories: [],
};

export function useSecurityOverview() {
  return useQuery({
    queryKey: [...SECURITY_QUERY_KEY, 'overview'],
    queryFn: () => pulseApi.securityOverview(),
    ...LIVE_QUERY_OPTIONS,
  });
}

export function useSecurityScans(params = {}, options = {}) {
  return useQuery({
    queryKey: [...SECURITY_QUERY_KEY, 'scans', params],
    queryFn: () => pulseApi.securityScans(params),
    ...LIVE_QUERY_OPTIONS,
    ...options,
  });
}

export function useSecurityScan(scanId, options = {}) {
  return useQuery({
    queryKey: [...SECURITY_QUERY_KEY, 'scan', scanId],
    queryFn: () => pulseApi.securityScan(scanId),
    enabled: Boolean(scanId),
    ...LIVE_QUERY_OPTIONS,
    ...options,
  });
}

export function useSecurityFindings(scanId, params = {}, options = {}) {
  return useQuery({
    queryKey: [...SECURITY_QUERY_KEY, 'findings', scanId, params],
    queryFn: () => pulseApi.securityFindings(scanId, params),
    enabled: Boolean(scanId),
    ...LIVE_QUERY_OPTIONS,
    ...options,
  });
}

export function useStartSecurityScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => pulseApi.startSecurityScan(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SECURITY_QUERY_KEY }),
  });
}

export function useCancelSecurityScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scanId) => pulseApi.cancelSecurityScan(scanId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SECURITY_QUERY_KEY }),
  });
}

export function useUpdateSecurityFinding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => pulseApi.updateSecurityFinding(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SECURITY_QUERY_KEY }),
  });
}

export function useFixSecurityFindings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => pulseApi.fixSecurityFindings(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SECURITY_QUERY_KEY }),
  });
}
