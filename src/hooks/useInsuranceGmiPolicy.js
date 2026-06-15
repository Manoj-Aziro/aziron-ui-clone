import { useQuery } from '@tanstack/react-query';
import {
  fetchActivePolicyDetails,
  fetchAgentConfig,
  fetchEnrollmentPrefill,
  fetchMyEnrollment,
  fetchPendingEnrollmentStatus,
  transformPremiumData,
} from '@/services/insuranceGmiService';

/**
 * Query key for GMI policies - used for invalidation and cache management
 */
export const GMI_POLICY_QUERY_KEY = ['gmi', 'policy', 'active-details'];
export const GMI_ENROLLMENT_PREFILL_QUERY_KEY = ['gmi', 'enrollment', 'prefill'];
export const GMI_PENDING_ENROLLMENT_QUERY_KEY = ['gmi', 'user', 'pending-enrollment'];
export const GMI_MY_ENROLLMENT_QUERY_KEY = ['gmi', 'user', 'my-enrollment'];
export const GMI_AGENT_CONFIG_QUERY_KEY = ['gmi', 'agent-config'];

/**
 * Custom hook to fetch active GMI policy details with TanStack Query
 * Handles loading, error, and caching automatically
 *
 * @param {Object} options - Query options
 * @param {boolean} options.enabled - Whether to run the query (default: true)
 * @returns {Object} Query result object
 *   - data: Transformed premium data with coverage options and premiums
 *   - isLoading: Whether data is being fetched
 *   - isError: Whether query failed
 *   - error: Error object if failed
 *   - isSuccess: Whether query succeeded
 */
export const useActivePolicyDetails = (options = {}) => {
  const { enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: GMI_POLICY_QUERY_KEY,
    queryFn: async () => {
      const response = await fetchActivePolicyDetails();
      // Transform raw API response to UI-friendly format
      return transformPremiumData(response.data || response);
    },
    enabled,
    staleTime: 1000 * 60 * 5, // 5 minutes
    gcTime: 1000 * 60 * 30, // 30 minutes (formerly cacheTime)
    retry: 2,
    ...queryOptions,
  });
};

/**
 * Hook to get coverage options from active policy
 * @param {Object} options - Query options
 * @returns {Object} Query result with coverageOptions array
 */
export const useCoverageOptions = (options = {}) => {
  const query = useActivePolicyDetails(options);

  return {
    ...query,
    data: query.data?.coverageOptions || [],
  };
};

/**
 * Hook to get age groups from active policy
 * @param {Object} options - Query options
 * @returns {Object} Query result with ageGroups array
 */
export const useAgeGroups = (options = {}) => {
  const query = useActivePolicyDetails(options);

  return {
    ...query,
    data: query.data?.ageGroups || [],
  };
};

/**
 * Hook to fetch enrollment prefill data
 * @param {Object} options - Query options
 * @returns {Object} Query result with prefill response body in data
 */
export const useEnrollmentPrefill = (options = {}) => {
  const { enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: GMI_ENROLLMENT_PREFILL_QUERY_KEY,
    queryFn: async () => {
      const response = await fetchEnrollmentPrefill();
      return response?.data || response;
    },
    enabled,
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 10,
    retry: 1,
    ...queryOptions,
  });
};

/**
 * Hook to fetch user pending enrollment status
 * @param {Object} options - Query options
 * @returns {Object} Query result with pending_enrollment and enrollment_id in data
 */
export const usePendingEnrollmentStatus = (options = {}) => {
  const { enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: GMI_PENDING_ENROLLMENT_QUERY_KEY,
    queryFn: async () => {
      const response = await fetchPendingEnrollmentStatus();
      return response?.data || response;
    },
    enabled,
    staleTime: 1000 * 60,
    gcTime: 1000 * 60 * 5,
    retry: 1,
    ...queryOptions,
  });
};

/**
 * Hook to fetch submitted enrollment details for current user
 * @param {Object} options - Query options
 * @returns {Object} Query result with enrollment data
 */
export const useMyEnrollment = (options = {}) => {
  const { enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: GMI_MY_ENROLLMENT_QUERY_KEY,
    queryFn: async () => {
      const response = await fetchMyEnrollment();
      return response?.data || response;
    },
    enabled,
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 10,
    retry: 1,
    ...queryOptions,
  });
};

/**
 * Hook to fetch the insurance policy assistant agent configuration
 * @param {Object} options - Query options
 * @returns {Object} Query result with agent_id in data
 */
export const useAgentConfig = (options = {}) => {
  const { enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: GMI_AGENT_CONFIG_QUERY_KEY,
    queryFn: async () => {
      const response = await fetchAgentConfig();
      return response?.data || response;
    },
    enabled,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    retry: 1,
    ...queryOptions,
  });
};
