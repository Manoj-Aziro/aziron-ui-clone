import { describe, expect, it, vi } from 'vitest';

vi.mock('@/constants', () => ({
  API_VER_ONE: '/api/v1',
}));

import { CONFIG_ENDPOINTS } from '../api-contsants';

describe('api-contsants CONFIG_ENDPOINTS', () => {
  it('builds endpoints from the insurance base url', () => {
    expect(CONFIG_ENDPOINTS.AGE_GROUPS).toBe('/api/v1/gmi/admin/age-groups');
    expect(CONFIG_ENDPOINTS.ACTIVE_POLICY).toBe('/api/v1/gmi/admin/policies');
    expect(CONFIG_ENDPOINTS.PREMIUM_GRID).toBe('/api/v1/gmi/admin/premiums');
    expect(CONFIG_ENDPOINTS.SUM_INSURED).toBe('/api/v1/gmi/admin/sum-insured');
  });

  it('exposes exactly the expected keys', () => {
    expect(Object.keys(CONFIG_ENDPOINTS).sort()).toEqual([
      'ACTIVE_POLICY',
      'AGE_GROUPS',
      'PREMIUM_GRID',
      'SUM_INSURED',
    ]);
  });
});
