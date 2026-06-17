/**
 * Unit tests for Insurance GMI Service and Hooks
 *
 * Run with: npm run test
 */

import { createElement } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fetchActivePolicyDetails,
  transformPremiumData,
  calculatePremiumForMembers,
} from '@/services/insuranceGmiService';
import { useActivePolicyDetails } from '@/hooks/useInsuranceGmiPolicy';

// Mock API response (hoisted so it can be referenced inside the hoisted vi.mock factory)
const mockApiResponse = vi.hoisted(() => ({
  policy: {
    id: 'pol-123',
    name: 'GMI Policy 2025-26',
    policy_number: 'POL-2025-001',
    effective_date: '2025-04-01T00:00:00Z',
    expiry_date: '2026-03-31T00:00:00Z',
  },
  age_groups: [
    {
      id: 'ag-1',
      name: '0-5',
      min_age: 0,
      max_age: 5,
    },
    {
      id: 'ag-2',
      name: '19-35',
      min_age: 19,
      max_age: 35,
    },
  ],
  sum_insured: [
    {
      id: 'si-1',
      amount: 500000,
      name: '₹5 Lakhs',
      description: 'Basic coverage',
      is_default: true,
      is_active: true,
    },
    {
      id: 'si-2',
      amount: 1500000,
      name: '₹15 Lakhs',
      description: 'Premium coverage',
      is_default: false,
      is_active: true,
    },
  ],
  premiums: [
    {
      id: 'prem-1',
      age_group_id: 'ag-2',
      sum_insured_id: 'si-1',
      dependent_type: 'self',
      premium_amount: 3000,
      company_share: 2100,
      employee_share: 900,
      is_active: true,
    },
    {
      id: 'prem-2',
      age_group_id: 'ag-2',
      sum_insured_id: 'si-1',
      dependent_type: 'spouse',
      premium_amount: 5000,
      company_share: 3500,
      employee_share: 1500,
      is_active: true,
    },
    {
      id: 'prem-3',
      age_group_id: 'ag-1',
      sum_insured_id: 'si-2',
      dependent_type: 'child',
      premium_amount: 5200,
      company_share: 3640,
      employee_share: 1560,
      is_active: true,
    },
    {
      id: 'prem-4',
      age_group_id: 'ag-2',
      sum_insured_id: 'si-2',
      dependent_type: 'self',
      premium_amount: 6000,
      company_share: 4200,
      employee_share: 1800,
      is_active: true,
    },
    {
      id: 'prem-5',
      age_group_id: 'ag-2',
      sum_insured_id: 'si-2',
      dependent_type: 'spouse',
      premium_amount: 9000,
      company_share: 6300,
      employee_share: 2700,
      is_active: true,
    },
  ],
}));

// Mock the service module: stub the network call, keep the real pure transforms.
vi.mock('@/services/insuranceGmiService', async (importActual) => {
  const actual = await importActual();
  return {
    ...actual,
    fetchActivePolicyDetails: vi.fn(() => Promise.resolve({ data: mockApiResponse })),
  };
});

describe('Insurance GMI Service', () => {
  describe('transformPremiumData', () => {
    it('should transform API response to UI structure', () => {
      const result = transformPremiumData(mockApiResponse);

      expect(result.coverageOptions).toHaveLength(2);
      expect(result.coverageOptions[0]).toEqual({
        id: 'si-1',
        amount: 500000,
        name: '₹5 Lakhs',
        description: 'Basic coverage',
        isDefault: true,
      });
    });

    it('should organize premiums by coverage and age group', () => {
      const result = transformPremiumData(mockApiResponse);

      expect(result.premiumsByOption['si-1']).toBeDefined();
      expect(result.premiumsByOption['si-1']['ag-2']).toBeDefined();
      expect(result.premiumsByOption['si-1']['ag-2'].premiums).toHaveLength(2);
    });

    it('should return empty structure for invalid data', () => {
      const result = transformPremiumData({});

      expect(result.coverageOptions).toEqual([]);
      expect(result.premiumsByOption).toEqual({});
    });

    it('should handle missing fields gracefully', () => {
      const incompleteData = {
        sum_insured: [],
        age_groups: [],
        premiums: [],
      };

      const result = transformPremiumData(incompleteData);

      expect(result.coverageOptions).toEqual([]);
      expect(result.premiumsByOption).toEqual({});
    });
  });

  describe('calculatePremiumForMembers', () => {
    let transformedData;

    beforeEach(() => {
      transformedData = transformPremiumData(mockApiResponse);
    });

    it('should calculate total premium for single member', () => {
      const familyMembers = [
        {
          name: 'John',
          relation: 'spouse',
          age: 30,
        },
      ];

      const result = calculatePremiumForMembers('si-1', familyMembers, transformedData);

      expect(result.totalPremium).toBe(5000);
      expect(result.totalCompanyShare).toBe(3500);
      expect(result.totalEmployeeShare).toBe(1500);
      expect(result.breakdown).toHaveLength(1);
    });

    it('should calculate total premium for multiple members', () => {
      const familyMembers = [
        { name: 'John', relation: 'spouse', age: 30 },
        { name: 'Jane', relation: 'child', age: 3 },
      ];

      const result = calculatePremiumForMembers('si-2', familyMembers, transformedData);

      // Only spouse should be found in age group 19-35, child is in different age group
      expect(result.breakdown.length).toBeGreaterThanOrEqual(1);
    });

    it('should return zero premium for invalid coverage', () => {
      const familyMembers = [{ name: 'John', relation: 'spouse', age: 30 }];

      const result = calculatePremiumForMembers('invalid-id', familyMembers, transformedData);

      expect(result.totalPremium).toBe(0);
      expect(result.breakdown).toHaveLength(0);
    });

    it('should return zero premium for empty family members', () => {
      const result = calculatePremiumForMembers('si-1', [], transformedData);

      expect(result.totalPremium).toBe(0);
      expect(result.breakdown).toHaveLength(0);
    });

    it('should handle members without matching dependent type', () => {
      const familyMembers = [{ name: 'Unknown', relation: 'unknown-type', age: 30 }];

      const result = calculatePremiumForMembers('si-1', familyMembers, transformedData);

      expect(result.breakdown).toHaveLength(0);
    });
  });
});

describe('useActivePolicyDetails Hook', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
  });

  it('should fetch and transform policy data', async () => {
    const wrapper = ({ children }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useActivePolicyDetails(), { wrapper });

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.data).toBeDefined();
    expect(result.current.data.coverageOptions).toBeDefined();
  });

  it('should handle loading state', () => {
    const wrapper = ({ children }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useActivePolicyDetails(), { wrapper });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeUndefined();
  });

  it('should respect enabled option', () => {
    const wrapper = ({ children }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useActivePolicyDetails({ enabled: false }), { wrapper });

    expect(result.current.isLoading).toBe(false);
  });
});

describe('Premium Calculation Scenarios', () => {
  let transformedData;

  beforeEach(() => {
    transformedData = transformPremiumData(mockApiResponse);
  });

  it('should calculate correct breakdown for enrollment proposal', () => {
    // Scenario: Admin enrolling self and spouse
    const familyMembers = [
      { name: 'Admin', relation: 'self', age: 28 },
      { name: 'Spouse', relation: 'spouse', age: 27 },
    ];

    // Calculate for basic coverage
    const basicResult = calculatePremiumForMembers('si-1', familyMembers, transformedData);

    expect(basicResult.totalPremium).toBe(8000); // 3000 + 5000
    expect(basicResult.totalCompanyShare).toBe(5600); // 2100 + 3500
    expect(basicResult.totalEmployeeShare).toBe(2400); // 900 + 1500

    // Calculate for premium coverage
    const premiumResult = calculatePremiumForMembers('si-2', familyMembers, transformedData);

    expect(premiumResult.totalPremium).toBeGreaterThan(basicResult.totalPremium);
  });

  it('should match real-world premium calculation', () => {
    // Real scenario from test data
    const members = [
      { name: 'Alexandra', relation: 'self', age: 32 },
      { name: 'John', relation: 'father', age: 60 },
      { name: 'Mary', relation: 'mother', age: 55 },
    ];

    const result = calculatePremiumForMembers('si-1', members, transformedData);

    // Breakdown should contain entries for matching members
    expect(result.breakdown.length).toBeGreaterThan(0);
    expect(result.totalPremium).toBeGreaterThan(0);
  });
});
