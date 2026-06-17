import { describe, it, expect, vi } from 'vitest';

vi.mock('../InsuranceDetailsCard', () => ({ default: () => null }));
vi.mock('../InsuranceHeroCard', () => ({ default: () => null }));

import * as barrel from '../index';

describe('insurance-tab index barrel', () => {
  it('re-exports InsuranceDetailsCard and InsuranceHeroCard', () => {
    expect(barrel.InsuranceDetailsCard).toBeDefined();
    expect(barrel.InsuranceHeroCard).toBeDefined();
  });
});
