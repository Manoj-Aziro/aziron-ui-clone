import apiClient from '@/lib/apiClient';
import { CONFIG_ENDPOINTS } from '../common/api-contsants';

const { ACTIVE_POLICY, SUM_INSURED } = CONFIG_ENDPOINTS;

async function fetchActivePolicyId() {
  const { data } = await apiClient.get(ACTIVE_POLICY);
  const { policies } = data || {};
  const [activePolicy] = policies.filter((policy) => policy.is_active);
  return activePolicy?.id || null;
}

/**
 * Fetch default coverage from the sum-insured API.
 * Returns the amount of the option where is_default is true.
 */
export async function fetchDefaultCoverage() {
  const policyId = await fetchActivePolicyId();
  if (!policyId) {
    throw new Error('No active policy found');
  }

  const { data } = await apiClient.get(`${SUM_INSURED}?policy_id=${policyId}`);
  const options = Array.isArray(data) ? data : [];

  const defaultOption = options.find((opt) => opt.is_default === true);
  if (!defaultOption) {
    throw new Error('No default coverage found');
  }

  return {
    amount: defaultOption.amount,
    name: defaultOption.name,
    description: defaultOption.description,
  };
}
