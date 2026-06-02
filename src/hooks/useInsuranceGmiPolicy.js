import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  fetchPolicyDetails,
  fetchEnrollmentPrefillData,
  fetchPendingStatus,
} from '@/redux/slices/insuranceGmiSlice';

export const GMI_POLICY_QUERY_KEY = ['gmi', 'policy', 'active-details'];
export const GMI_ENROLLMENT_PREFILL_QUERY_KEY = ['gmi', 'enrollment', 'prefill'];
export const GMI_PENDING_ENROLLMENT_QUERY_KEY = ['gmi', 'user', 'pending-enrollment'];

export const useActivePolicyDetails = (options = {}) => {
  const { enabled = true } = options;
  const dispatch = useDispatch();
  const { policyDetails, isPolicyLoading, policyError } = useSelector((state) => state.insuranceGmi);

  useEffect(() => {
    if (enabled && !policyDetails && !isPolicyLoading) {
      dispatch(fetchPolicyDetails());
    }
  }, [enabled, policyDetails, isPolicyLoading, dispatch]);

  return {
    data: policyDetails,
    isLoading: isPolicyLoading,
    isError: !!policyError,
    error: policyError,
    isSuccess: !!policyDetails && !isPolicyLoading,
  };
};

export const useCoverageOptions = (options = {}) => {
  const query = useActivePolicyDetails(options);

  return {
    ...query,
    data: query.data?.coverageOptions || [],
  };
};

export const useAgeGroups = (options = {}) => {
  const query = useActivePolicyDetails(options);

  return {
    ...query,
    data: query.data?.ageGroups || [],
  };
};

export const useEnrollmentPrefill = (options = {}) => {
  const { enabled = true } = options;
  const dispatch = useDispatch();
  const { enrollmentPrefill, isPrefillLoading, prefillError } = useSelector((state) => state.insuranceGmi);

  useEffect(() => {
    if (enabled && !enrollmentPrefill && !isPrefillLoading) {
      dispatch(fetchEnrollmentPrefillData());
    }
  }, [enabled, enrollmentPrefill, isPrefillLoading, dispatch]);

  return {
    data: enrollmentPrefill,
    isLoading: isPrefillLoading,
    isError: !!prefillError,
    error: prefillError,
    isSuccess: !!enrollmentPrefill && !isPrefillLoading,
  };
};

export const usePendingEnrollmentStatus = (options = {}) => {
  const { enabled = true } = options;
  const dispatch = useDispatch();
  const { pendingStatus, isPendingStatusLoading, pendingStatusError } = useSelector((state) => state.insuranceGmi);

  useEffect(() => {
    if (enabled && !pendingStatus && !isPendingStatusLoading) {
      dispatch(fetchPendingStatus());
    }
  }, [enabled, pendingStatus, isPendingStatusLoading, dispatch]);

  return {
    data: pendingStatus,
    isLoading: isPendingStatusLoading,
    isError: !!pendingStatusError,
    error: pendingStatusError,
    isSuccess: !!pendingStatus && !isPendingStatusLoading,
  };
};
