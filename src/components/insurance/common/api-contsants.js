import { API_VER_ONE } from '@/constants';

const INSURANCE_BASE_URL = `${API_VER_ONE}/gmi/admin`;

export const CONFIG_ENDPOINTS = {
  AGE_GROUPS: `${INSURANCE_BASE_URL}/age-groups`,
  ACTIVE_POLICY: `${INSURANCE_BASE_URL}/policies`,
  PREMIUM_GRID: `${INSURANCE_BASE_URL}/premiums`,
  SUM_INSURED: `${INSURANCE_BASE_URL}/sum-insured`,
};
