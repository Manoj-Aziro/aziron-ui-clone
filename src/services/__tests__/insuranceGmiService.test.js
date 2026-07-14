import { describe, expect, it, vi, beforeEach } from 'vitest';

const { apiClientMock } = vi.hoisted(() => ({
  apiClientMock: {
    get: vi.fn(() => 'get-result'),
    post: vi.fn(() => 'post-result'),
  },
}));

vi.mock('@/lib/apiClient', () => ({ default: apiClientMock }));

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    GMI: {
      ACTIVE_POLICY_DETAILS: '/gmi/active',
      AGENT_CONFIG: '/gmi/agent-config',
      ENROLLMENT_PREFILL: '/gmi/prefill',
      PENDING_ENROLLMENT: '/gmi/pending',
      ENROLLMENT_DRAFT: '/gmi/draft',
      ENROLLMENT_SUBMIT: '/gmi/submit',
      ENROLLMENT_MY: '/gmi/my',
      PREMIUM_CALCULATE: '/gmi/premium',
    },
  },
}));

import {
  fetchActivePolicyDetails,
  fetchAgentConfig,
  fetchEnrollmentPrefill,
  fetchPendingEnrollmentStatus,
  saveEnrollmentDraft,
  submitEnrollment,
  fetchMyEnrollment,
  calculatePremiumFromApi,
  transformPremiumData,
  calculatePremiumForMembers,
} from '../insuranceGmiService';

describe('insuranceGmiService - API wrappers', () => {
  beforeEach(() => {
    apiClientMock.get.mockClear();
    apiClientMock.post.mockClear();
  });

  it('calls GET endpoints', () => {
    expect(fetchActivePolicyDetails()).toBe('get-result');
    expect(fetchAgentConfig()).toBe('get-result');
    expect(fetchEnrollmentPrefill()).toBe('get-result');
    expect(fetchPendingEnrollmentStatus()).toBe('get-result');
    expect(fetchMyEnrollment()).toBe('get-result');

    expect(apiClientMock.get).toHaveBeenCalledWith('/gmi/active');
    expect(apiClientMock.get).toHaveBeenCalledWith('/gmi/agent-config');
    expect(apiClientMock.get).toHaveBeenCalledWith('/gmi/prefill');
    expect(apiClientMock.get).toHaveBeenCalledWith('/gmi/pending');
    expect(apiClientMock.get).toHaveBeenCalledWith('/gmi/my');
  });

  it('calls POST endpoints with payloads', () => {
    const draft = { enrollment_id: 'e1', dependents: [] };
    const submit = { enrollment_id: 'e1' };
    const premium = { coverage: 'x' };

    expect(saveEnrollmentDraft(draft)).toBe('post-result');
    expect(submitEnrollment(submit)).toBe('post-result');
    expect(calculatePremiumFromApi(premium)).toBe('post-result');

    expect(apiClientMock.post).toHaveBeenCalledWith('/gmi/draft', draft);
    expect(apiClientMock.post).toHaveBeenCalledWith('/gmi/submit', submit);
    expect(apiClientMock.post).toHaveBeenCalledWith('/gmi/premium', premium);
  });
});

describe('transformPremiumData', () => {
  it('returns empty structure when required keys are missing', () => {
    expect(transformPremiumData(null)).toEqual({ coverageOptions: [], premiumsByOption: {} });
    expect(transformPremiumData({ premiums: [] })).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
    expect(transformPremiumData({ premiums: [], age_groups: [] })).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
  });

  const fullData = {
    policy: {
      id: 'p1',
      name: 'Policy',
      policy_number: 'PN1',
      effective_date: '2026-01-01',
      expiry_date: '2027-01-01',
    },
    sum_insured: [
      {
        id: 'si2',
        amount: 200000,
        name: 'High',
        description: 'd2',
        is_active: true,
        is_default: false,
      },
      {
        id: 'si1',
        amount: 100000,
        name: 'Low',
        description: 'd1',
        is_active: true,
        is_default: true,
      },
      { id: 'si3', amount: 300000, name: 'Inactive', is_active: false },
    ],
    age_groups: [
      { id: 'ag1', name: '0-30', min_age: 0, max_age: 30, is_active: true },
      { id: 'ag2', name: '31-60', min_age: 31, max_age: 60 },
      { id: 'ag3', name: 'disabled', min_age: 61, max_age: 99, is_active: false },
    ],
    premiums: [
      {
        id: 'pr1',
        sum_insured_id: 'si1',
        age_group_id: 'ag1',
        is_active: true,
        dependent_type: 'self',
        premium_amount: 1000,
        company_share: 600,
        employee_share: 400,
      },
      {
        id: 'pr2',
        sum_insured_id: 'si1',
        age_group_id: 'ag1',
        is_active: false,
        dependent_type: 'spouse',
        premium_amount: 999,
        company_share: 0,
        employee_share: 0,
      },
    ],
  };

  it('builds sorted coverage options and grouped premiums', () => {
    const result = transformPremiumData(fullData);

    expect(result.coverageOptions.map((c) => c.id)).toEqual(['si1', 'si2']);
    expect(result.coverageOptions[0]).toEqual({
      id: 'si1',
      amount: 100000,
      name: 'Low',
      description: 'd1',
      isDefault: true,
    });

    // ag3 (is_active:false) is excluded
    expect(result.ageGroups.map((a) => a.id)).toEqual(['ag1', 'ag2']);

    const si1ag1 = result.premiumsByOption.si1.ag1;
    expect(si1ag1.ageGroup).toEqual({ id: 'ag1', name: '0-30', minAge: 0, maxAge: 30 });
    // only the active premium is kept
    expect(si1ag1.premiums).toEqual([
      {
        id: 'pr1',
        dependentType: 'self',
        premiumAmount: 1000,
        companyShare: 600,
        employeeShare: 400,
      },
    ]);

    expect(result.policy).toEqual({
      id: 'p1',
      name: 'Policy',
      policyNumber: 'PN1',
      effectiveDate: '2026-01-01',
      expiryDate: '2027-01-01',
    });
  });
});

describe('calculatePremiumForMembers', () => {
  const premiumData = {
    premiumsByOption: {
      cov1: {
        ag1: {
          ageGroup: { id: 'ag1', name: '0-30', minAge: 0, maxAge: 30 },
          premiums: [
            {
              dependentType: 'self',
              premiumAmount: 1000,
              companyShare: 600,
              employeeShare: 400,
            },
          ],
        },
        ag2: {
          ageGroup: { id: 'ag2', name: '31-60', minAge: 31, maxAge: 60 },
          premiums: [
            {
              dependentType: 'spouse',
              premiumAmount: 2000,
              companyShare: 1000,
              employeeShare: 1000,
            },
          ],
        },
      },
    },
  };

  it('returns zeros when inputs are missing', () => {
    const empty = { totalPremium: 0, totalCompanyShare: 0, totalEmployeeShare: 0, breakdown: [] };
    expect(calculatePremiumForMembers(null, [], premiumData)).toEqual(empty);
    expect(calculatePremiumForMembers('cov1', null, premiumData)).toEqual(empty);
    expect(calculatePremiumForMembers('cov1', [], {})).toEqual(empty);
  });

  it('sums premiums for matching members and builds a breakdown', () => {
    const members = [
      { name: 'Me', relation: 'self', dependentType: 'self', age: 25 },
      { name: 'Spouse', relation: 'spouse', age: '45 years' },
    ];
    const result = calculatePremiumForMembers('cov1', members, premiumData);

    expect(result.totalPremium).toBe(3000);
    expect(result.totalCompanyShare).toBe(1600);
    expect(result.totalEmployeeShare).toBe(1400);
    expect(result.breakdown).toHaveLength(2);
    expect(result.breakdown[0]).toMatchObject({ name: 'Me', age: 25, ageGroup: '0-30' });
    expect(result.breakdown[1]).toMatchObject({ name: 'Spouse', age: 45, ageGroup: '31-60' });
  });

  it('skips members with an unparseable age or missing dependent type', () => {
    const members = [
      { name: 'NoAge', relation: 'self', age: 'unknown' },
      { name: 'NoRelation', age: 20 },
    ];
    const result = calculatePremiumForMembers('cov1', members, premiumData);
    expect(result.totalPremium).toBe(0);
    expect(result.breakdown).toEqual([]);
  });

  it('skips members whose age falls outside any age group', () => {
    const members = [{ name: 'Old', relation: 'self', age: 80 }];
    const result = calculatePremiumForMembers('cov1', members, premiumData);
    expect(result.totalPremium).toBe(0);
  });

  it('skips members with no premium for their dependent type', () => {
    const members = [{ name: 'Child', relation: 'child', age: 10 }];
    const result = calculatePremiumForMembers('cov1', members, premiumData);
    expect(result.totalPremium).toBe(0);
  });

  it('handles a coverage id with no premiums-by-age-group entry', () => {
    const members = [{ name: 'Me', relation: 'self', age: 25 }];
    const result = calculatePremiumForMembers('missing-cov', members, premiumData);
    expect(result.totalPremium).toBe(0);
    expect(result.breakdown).toEqual([]);
  });

  it('accepts a numeric age directly via the relation fallback', () => {
    const members = [{ name: 'Me', relation: 'self', age: 30 }];
    const result = calculatePremiumForMembers('cov1', members, premiumData);
    expect(result.totalPremium).toBe(1000);
  });
});
