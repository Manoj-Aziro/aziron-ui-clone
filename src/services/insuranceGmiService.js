import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

const normalizeDependentType = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

const parseMemberAge = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const match = /\d+/.exec(value);
    if (match) {
      return Number.parseInt(match[0], 10);
    }
  }

  return Number.NaN;
};

/**
 * Fetch active GMI policy details with age groups, premiums, and sum insured
 * @returns {Promise} Response with policy, age_groups, premiums, sum_insured
 */
export const fetchActivePolicyDetails = () => {
  return apiClient.get(API_ENDPOINTS.GMI.ACTIVE_POLICY_DETAILS);
};

/**
 * Fetch GMI agent config (returns agent_id for the insurance policy assistant)
 * @returns {Promise} Response with agent_id
 */
export const fetchAgentConfig = () => {
  return apiClient.get(API_ENDPOINTS.GMI.AGENT_CONFIG);
};

/**
 * Fetch enrollment prefill data for current employee
 * @returns {Promise} Response with mobile, age_groups, enrollments and optional dependents
 */
export const fetchEnrollmentPrefill = () => {
  return apiClient.get(API_ENDPOINTS.GMI.ENROLLMENT_PREFILL);
};

/**
 * Fetch user pending enrollment status
 * @returns {Promise} Response with pending_enrollment and enrollment_id
 */
export const fetchPendingEnrollmentStatus = () => {
  return apiClient.get(API_ENDPOINTS.GMI.PENDING_ENROLLMENT);
};

/**
 * Save enrollment draft with dependents
 * @param {Object} payload - Draft payload with enrollment_id and dependents
 * @returns {Promise}
 */
export const saveEnrollmentDraft = (payload) => {
  return apiClient.post(API_ENDPOINTS.GMI.ENROLLMENT_DRAFT, payload);
};

/**
 * Submit enrollment for processing
 * @param {Object} payload - Submit payload with enrollment_id and dependents
 * @returns {Promise}
 */
export const submitEnrollment = (payload) => {
  return apiClient.post(API_ENDPOINTS.GMI.ENROLLMENT_SUBMIT, payload);
};

/**
 * Fetch submitted enrollment details for current user
 * @returns {Promise}
 */
export const fetchMyEnrollment = () => {
  return apiClient.get(API_ENDPOINTS.GMI.ENROLLMENT_MY);
};

/**
 * Calculate premium from backend for selected coverage and dependents
 * @param {Object} payload - Premium calculation payload
 * @returns {Promise}
 */
export const calculatePremiumFromApi = (payload) => {
  return apiClient.post(API_ENDPOINTS.GMI.PREMIUM_CALCULATE, payload);
};

/**
 * Transform premium data by age group and sum insured for UI consumption
 * @param {Object} data - Raw API response
 * @returns {Object} Structured premium data organized by coverage amount
 */
export const transformPremiumData = (data) => {
  if (!data?.premiums || !data?.age_groups || !data?.sum_insured) {
    return { coverageOptions: [], premiumsByOption: {} };
  }

  // Create coverage options from sum_insured
  const coverageOptions = data.sum_insured
    .filter((si) => si.is_active)
    .map((si) => ({
      id: si.id,
      amount: si.amount,
      name: si.name,
      description: si.description,
      isDefault: si.is_default,
    }))
    .sort((a, b) => a.amount - b.amount);

  // Group premiums by sum_insured and age_group
  const premiumsByOption = {};

  coverageOptions.forEach((coverage) => {
    premiumsByOption[coverage.id] = {};

    data.age_groups
      .filter((ag) => ag.is_active !== false)
      .forEach((ageGroup) => {
        const premiumsForCoverage = data.premiums.filter(
          (p) => p.sum_insured_id === coverage.id && p.age_group_id === ageGroup.id && p.is_active
        );

        premiumsByOption[coverage.id][ageGroup.id] = {
          ageGroup: {
            id: ageGroup.id,
            name: ageGroup.name,
            minAge: ageGroup.min_age,
            maxAge: ageGroup.max_age,
          },
          premiums: premiumsForCoverage.map((p) => ({
            id: p.id,
            dependentType: p.dependent_type,
            premiumAmount: p.premium_amount,
            companyShare: p.company_share,
            employeeShare: p.employee_share,
          })),
        };
      });
  });

  return {
    coverageOptions,
    premiumsByOption,
    policy: {
      id: data.policy?.id,
      name: data.policy?.name,
      policyNumber: data.policy?.policy_number,
      effectiveDate: data.policy?.effective_date,
      expiryDate: data.policy?.expiry_date,
    },
    ageGroups: data.age_groups.filter((ag) => ag.is_active !== false),
  };
};

/**
 * Calculate total premium for selected coverage and family members
 * @param {string} coverageId - Coverage/sum_insured ID
 * @param {Array} familyMembers - Array of family members with age
 * @param {Object} premiumData - Transformed premium data
 * @returns {Object} Calculated premium breakdown
 */
export const calculatePremiumForMembers = (coverageId, familyMembers, premiumData) => {
  if (!coverageId || !familyMembers || !premiumData?.premiumsByOption) {
    return {
      totalPremium: 0,
      totalCompanyShare: 0,
      totalEmployeeShare: 0,
      breakdown: [],
    };
  }

  const premiumsByAgeGroup = premiumData.premiumsByOption[coverageId] || {};
  let totalPremium = 0;
  let totalCompanyShare = 0;
  let totalEmployeeShare = 0;
  const breakdown = [];

  familyMembers.forEach((member) => {
    const memberAge = parseMemberAge(member?.age);
    const dependentType = normalizeDependentType(member?.dependentType ?? member?.relation);

    if (!Number.isFinite(memberAge) || !dependentType) {
      return;
    }

    // Find appropriate age group
    const ageGroupData = Object.values(premiumsByAgeGroup).find(
      (data) => memberAge >= data.ageGroup.minAge && memberAge <= data.ageGroup.maxAge
    );

    if (ageGroupData) {
      // Find premium for this dependent type
      const premium = ageGroupData.premiums.find(
        (p) => normalizeDependentType(p.dependentType) === dependentType
      );

      if (premium) {
        totalPremium += premium.premiumAmount;
        totalCompanyShare += premium.companyShare;
        totalEmployeeShare += premium.employeeShare;

        breakdown.push({
          name: member.name,
          relation: member.relation,
          age: memberAge,
          ageGroup: ageGroupData.ageGroup.name,
          premium: premium.premiumAmount,
          companyShare: premium.companyShare,
          employeeShare: premium.employeeShare,
        });
      }
    }
  });

  return {
    totalPremium,
    totalCompanyShare,
    totalEmployeeShare,
    breakdown,
  };
};
