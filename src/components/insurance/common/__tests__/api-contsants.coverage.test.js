import { describe, it, expect } from 'vitest';

import { API_VER_ONE } from '@/constants';
import { CONFIG_ENDPOINTS } from '../api-contsants';

// The module exports CONFIG_ENDPOINTS and additionally evaluates several
// non-exported, module-level constant declarations (PREMIUM_GRID_RESPONSE, pr,
// ddd, aab). Importing the module executes all of those statements, so the
// assertions below focus on the only public surface: CONFIG_ENDPOINTS, which is
// derived from the shared API_VER_ONE base.
const INSURANCE_BASE_URL = `${API_VER_ONE}/gmi/admin`;

describe('insurance/common/api-contsants CONFIG_ENDPOINTS', () => {
  it('exports a CONFIG_ENDPOINTS object', () => {
    expect(CONFIG_ENDPOINTS).toBeTypeOf('object');
    expect(CONFIG_ENDPOINTS).not.toBeNull();
  });

  it('exposes exactly the expected endpoint keys', () => {
    expect(Object.keys(CONFIG_ENDPOINTS).sort()).toEqual(
      ['ACTIVE_POLICY', 'AGE_GROUPS', 'PREMIUM_GRID', 'SUM_INSURED'].sort(),
    );
  });

  it('builds each endpoint from the shared insurance base url', () => {
    expect(CONFIG_ENDPOINTS.AGE_GROUPS).toBe(`${INSURANCE_BASE_URL}/age-groups`);
    expect(CONFIG_ENDPOINTS.ACTIVE_POLICY).toBe(`${INSURANCE_BASE_URL}/policies`);
    expect(CONFIG_ENDPOINTS.PREMIUM_GRID).toBe(`${INSURANCE_BASE_URL}/premiums`);
    expect(CONFIG_ENDPOINTS.SUM_INSURED).toBe(`${INSURANCE_BASE_URL}/sum-insured`);
  });

  it('derives endpoints from API_VER_ONE so all share the admin prefix', () => {
    expect(INSURANCE_BASE_URL).toBe('/api/v1/gmi/admin');
    Object.values(CONFIG_ENDPOINTS).forEach((url) => {
      expect(typeof url).toBe('string');
      expect(url.startsWith(`${API_VER_ONE}/gmi/admin/`)).toBe(true);
    });
  });

  it('produces distinct paths for every endpoint', () => {
    const values = Object.values(CONFIG_ENDPOINTS);
    expect(new Set(values).size).toBe(values.length);
  });
});
