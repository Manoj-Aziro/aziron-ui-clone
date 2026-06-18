import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the apiClient default export (has get/post used by the service)
vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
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
} from '@/services/insuranceGmiService';

describe('insuranceGmiService - API passthrough functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchActivePolicyDetails GETs the active policy endpoint', () => {
    const resolved = { data: { ok: true } };
    apiClient.get.mockResolvedValue(resolved);

    const promise = fetchActivePolicyDetails();

    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.GMI.ACTIVE_POLICY_DETAILS);
    return expect(promise).resolves.toBe(resolved);
  });

  it('fetchAgentConfig GETs the agent config endpoint', () => {
    apiClient.get.mockResolvedValue({ data: { agent_id: 'a1' } });

    fetchAgentConfig();

    expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.GMI.AGENT_CONFIG);
  });

  it('fetchEnrollmentPrefill GETs the enrollment prefill endpoint', () => {
    apiClient.get.mockResolvedValue({});
    fetchEnrollmentPrefill();
    expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.GMI.ENROLLMENT_PREFILL);
  });

  it('fetchPendingEnrollmentStatus GETs the pending enrollment endpoint', () => {
    apiClient.get.mockResolvedValue({});
    fetchPendingEnrollmentStatus();
    expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.GMI.PENDING_ENROLLMENT);
  });

  it('fetchMyEnrollment GETs the my enrollment endpoint', () => {
    apiClient.get.mockResolvedValue({});
    fetchMyEnrollment();
    expect(apiClient.get).toHaveBeenCalledWith(API_ENDPOINTS.GMI.ENROLLMENT_MY);
  });

  it('saveEnrollmentDraft POSTs the draft payload to the draft endpoint', () => {
    const payload = { enrollment_id: 'e1', dependents: [{ id: 1 }] };
    apiClient.post.mockResolvedValue({ data: { saved: true } });

    saveEnrollmentDraft(payload);

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith(API_ENDPOINTS.GMI.ENROLLMENT_DRAFT, payload);
  });

  it('submitEnrollment POSTs the payload to the submit endpoint', () => {
    const payload = { enrollment_id: 'e2', dependents: [] };
    apiClient.post.mockResolvedValue({});
    submitEnrollment(payload);
    expect(apiClient.post).toHaveBeenCalledWith(API_ENDPOINTS.GMI.ENROLLMENT_SUBMIT, payload);
  });

  it('calculatePremiumFromApi POSTs the payload to the premium calculate endpoint', () => {
    const payload = { coverage_id: 'c1' };
    apiClient.post.mockResolvedValue({});
    calculatePremiumFromApi(payload);
    expect(apiClient.post).toHaveBeenCalledWith(API_ENDPOINTS.GMI.PREMIUM_CALCULATE, payload);
  });
});

describe('insuranceGmiService - transformPremiumData', () => {
  it('returns empty structure when premiums are missing', () => {
    expect(transformPremiumData(undefined)).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
    expect(transformPremiumData(null)).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
    expect(transformPremiumData({})).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
  });

  it('returns empty structure when age_groups missing but premiums/sum_insured present', () => {
    const data = { premiums: [], sum_insured: [] };
    expect(transformPremiumData(data)).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
  });

  it('returns empty structure when sum_insured missing', () => {
    const data = { premiums: [], age_groups: [] };
    expect(transformPremiumData(data)).toEqual({
      coverageOptions: [],
      premiumsByOption: {},
    });
  });

  it('transforms full data: filters inactive sum_insured, sorts coverage, maps premiums and policy', () => {
    const data = {
      policy: {
        id: 'p1',
        name: 'Group Medical',
        policy_number: 'GMI-001',
        effective_date: '2026-01-01',
        expiry_date: '2026-12-31',
      },
      sum_insured: [
        {
          id: 'si-300',
          amount: 300000,
          name: '3L',
          description: '3 Lakh',
          is_active: true,
          is_default: false,
        },
        {
          id: 'si-100',
          amount: 100000,
          name: '1L',
          description: '1 Lakh',
          is_active: true,
          is_default: true,
        },
        {
          id: 'si-x',
          amount: 999999,
          name: 'Inactive',
          description: 'no',
          is_active: false,
          is_default: false,
        },
      ],
      age_groups: [
        { id: 'ag-young', name: 'Young', min_age: 0, max_age: 35, is_active: true },
        { id: 'ag-old', name: 'Old', min_age: 36, max_age: 99, is_active: false },
        // is_active omitted -> treated as active (is_active !== false)
        { id: 'ag-mid', name: 'Mid', min_age: 36, max_age: 60 },
      ],
      premiums: [
        {
          id: 'pr-1',
          sum_insured_id: 'si-100',
          age_group_id: 'ag-young',
          is_active: true,
          dependent_type: 'self',
          premium_amount: 1000,
          company_share: 700,
          employee_share: 300,
        },
        {
          // inactive premium -> excluded
          id: 'pr-2',
          sum_insured_id: 'si-100',
          age_group_id: 'ag-young',
          is_active: false,
          dependent_type: 'spouse',
          premium_amount: 500,
          company_share: 250,
          employee_share: 250,
        },
        {
          // belongs to a coverage that is in options
          id: 'pr-3',
          sum_insured_id: 'si-300',
          age_group_id: 'ag-mid',
          is_active: true,
          dependent_type: 'child',
          premium_amount: 2000,
          company_share: 1000,
          employee_share: 1000,
        },
      ],
    };

    const result = transformPremiumData(data);

    // Coverage options: inactive filtered, sorted ascending by amount
    expect(result.coverageOptions.map((c) => c.id)).toEqual(['si-100', 'si-300']);
    expect(result.coverageOptions[0]).toEqual({
      id: 'si-100',
      amount: 100000,
      name: '1L',
      description: '1 Lakh',
      isDefault: true,
    });

    // policy mapped
    expect(result.policy).toEqual({
      id: 'p1',
      name: 'Group Medical',
      policyNumber: 'GMI-001',
      effectiveDate: '2026-01-01',
      expiryDate: '2026-12-31',
    });

    // ageGroups excludes the explicitly inactive group
    expect(result.ageGroups.map((g) => g.id)).toEqual(['ag-young', 'ag-mid']);

    // premiumsByOption keyed by coverage then age group
    const youngForSi100 = result.premiumsByOption['si-100']['ag-young'];
    expect(youngForSi100.ageGroup).toEqual({
      id: 'ag-young',
      name: 'Young',
      minAge: 0,
      maxAge: 35,
    });
    // only the active 'self' premium remains for that cell
    expect(youngForSi100.premiums).toEqual([
      {
        id: 'pr-1',
        dependentType: 'self',
        premiumAmount: 1000,
        companyShare: 700,
        employeeShare: 300,
      },
    ]);

    // mid age group for si-300 has the child premium
    const midForSi300 = result.premiumsByOption['si-300']['ag-mid'];
    expect(midForSi300.premiums).toEqual([
      {
        id: 'pr-3',
        dependentType: 'child',
        premiumAmount: 2000,
        companyShare: 1000,
        employeeShare: 1000,
      },
    ]);

    // cells with no matching premiums are empty arrays
    expect(result.premiumsByOption['si-100']['ag-mid'].premiums).toEqual([]);
  });

  it('handles missing policy object gracefully (undefined fields)', () => {
    const data = {
      sum_insured: [
        { id: 'si-1', amount: 100, name: 'A', description: '', is_active: true, is_default: false },
      ],
      age_groups: [{ id: 'ag-1', name: 'AG', min_age: 0, max_age: 100, is_active: true }],
      premiums: [],
    };
    const result = transformPremiumData(data);
    expect(result.policy).toEqual({
      id: undefined,
      name: undefined,
      policyNumber: undefined,
      effectiveDate: undefined,
      expiryDate: undefined,
    });
  });
});

describe('insuranceGmiService - calculatePremiumForMembers', () => {
  const premiumData = {
    premiumsByOption: {
      'si-100': {
        'ag-young': {
          ageGroup: { id: 'ag-young', name: 'Young', minAge: 0, maxAge: 35 },
          premiums: [
            {
              id: 'pr-self',
              dependentType: 'self',
              premiumAmount: 1000,
              companyShare: 700,
              employeeShare: 300,
            },
            {
              id: 'pr-spouse',
              dependentType: 'spouse',
              premiumAmount: 800,
              companyShare: 400,
              employeeShare: 400,
            },
          ],
        },
        'ag-old': {
          ageGroup: { id: 'ag-old', name: 'Old', minAge: 36, maxAge: 99 },
          premiums: [
            {
              id: 'pr-child',
              dependentType: 'child',
              premiumAmount: 500,
              companyShare: 250,
              employeeShare: 250,
            },
          ],
        },
      },
    },
  };

  it('returns zeroed result when coverageId missing', () => {
    expect(calculatePremiumForMembers(null, [{ age: 20, relation: 'self' }], premiumData)).toEqual({
      totalPremium: 0,
      totalCompanyShare: 0,
      totalEmployeeShare: 0,
      breakdown: [],
    });
  });

  it('returns zeroed result when familyMembers missing', () => {
    expect(calculatePremiumForMembers('si-100', null, premiumData)).toEqual({
      totalPremium: 0,
      totalCompanyShare: 0,
      totalEmployeeShare: 0,
      breakdown: [],
    });
  });

  it('returns zeroed result when premiumData has no premiumsByOption', () => {
    expect(calculatePremiumForMembers('si-100', [{ age: 20, relation: 'self' }], {})).toEqual({
      totalPremium: 0,
      totalCompanyShare: 0,
      totalEmployeeShare: 0,
      breakdown: [],
    });
  });

  it('handles unknown coverageId by defaulting to empty age-group map', () => {
    const result = calculatePremiumForMembers(
      'unknown',
      [{ age: 20, relation: 'self' }],
      premiumData
    );
    expect(result).toEqual({
      totalPremium: 0,
      totalCompanyShare: 0,
      totalEmployeeShare: 0,
      breakdown: [],
    });
  });

  it('calculates totals and breakdown for matching members', () => {
    const members = [
      { name: 'Emp', relation: 'self', age: 30 },
      { name: 'Wife', relation: 'spouse', age: 28 },
      { name: 'Kid', relation: 'child', age: 40 }, // matches ag-old child
    ];

    const result = calculatePremiumForMembers('si-100', members, premiumData);

    expect(result.totalPremium).toBe(1000 + 800 + 500);
    expect(result.totalCompanyShare).toBe(700 + 400 + 250);
    expect(result.totalEmployeeShare).toBe(300 + 400 + 250);
    expect(result.breakdown).toHaveLength(3);
    expect(result.breakdown[0]).toEqual({
      name: 'Emp',
      relation: 'self',
      age: 30,
      ageGroup: 'Young',
      premium: 1000,
      companyShare: 700,
      employeeShare: 300,
    });
    expect(result.breakdown[2].ageGroup).toBe('Old');
  });

  it('parses age from numeric, numeric-string, and uses dependentType over relation', () => {
    const members = [
      { name: 'A', dependentType: 'SELF', relation: 'spouse', age: '30 years' }, // string age, dependentType wins
      { name: 'B', relation: 'Spouse', age: 25 }, // case-insensitive relation
    ];

    const result = calculatePremiumForMembers('si-100', members, premiumData);

    // Member A: age parsed to 30, dependentType 'SELF' normalized -> self premium 1000
    // Member B: relation Spouse normalized -> spouse premium 800
    expect(result.totalPremium).toBe(1000 + 800);
    expect(result.breakdown.map((b) => b.premium)).toEqual([1000, 800]);
  });

  it('skips members with unparseable age', () => {
    const members = [
      { name: 'NoAge', relation: 'self', age: 'unknown' }, // no digits -> NaN
      { name: 'NullAge', relation: 'self', age: null },
    ];
    const result = calculatePremiumForMembers('si-100', members, premiumData);
    expect(result.totalPremium).toBe(0);
    expect(result.breakdown).toEqual([]);
  });

  it('skips members with missing dependent type/relation', () => {
    const members = [{ name: 'NoType', age: 30 }];
    const result = calculatePremiumForMembers('si-100', members, premiumData);
    expect(result.breakdown).toEqual([]);
  });

  it('skips members whose age falls outside all age groups', () => {
    const members = [{ name: 'TooOld', relation: 'self', age: 150 }];
    const result = calculatePremiumForMembers('si-100', members, premiumData);
    expect(result.breakdown).toEqual([]);
    expect(result.totalPremium).toBe(0);
  });

  it('skips members whose dependent type has no matching premium in the age group', () => {
    // age 30 -> ag-young, which has no 'child' premium
    const members = [{ name: 'YoungChild', relation: 'child', age: 30 }];
    const result = calculatePremiumForMembers('si-100', members, premiumData);
    expect(result.breakdown).toEqual([]);
    expect(result.totalPremium).toBe(0);
  });

  it('skips non-finite numeric age (Infinity)', () => {
    const members = [{ name: 'Inf', relation: 'self', age: Infinity }];
    const result = calculatePremiumForMembers('si-100', members, premiumData);
    expect(result.breakdown).toEqual([]);
  });
});
