export const WORK_PROFILE = [
  'EMP-2024-000',
  'Admin',
  'admin@aziro.com',
  'Operations',
  '2022-03-14',
];

export const SELF_FIELDS = [
  { label: 'Date of Birth', value: 'Apr 12, 1985' },
  { label: 'Age', value: '41 years' },
  { label: 'Premium', value: '₹4,852' },
];

/**
 * Single source of truth for family member types.
 * Each entry defines the UI label, auto-assigned gender, and backend relationship value.
 */
export const FAMILY_MEMBER_TYPES = [
  { label: 'Father', gender: 'Male', relationship: 'father' },
  { label: 'Mother', gender: 'Female', relationship: 'mother' },
  { label: 'Husband', gender: 'Male', relationship: 'husband' },
  { label: 'Wife', gender: 'Female', relationship: 'wife' },
  { label: 'Son', gender: 'Male', relationship: 'son' },
  { label: 'Daughter', gender: 'Female', relationship: 'daughter' },
];

/** Max number of family members that can be added */
export const MAX_FAMILY_MEMBERS = 5;

/** Max number of children that can be added */
export const MAX_CHILDREN = 2;

export const COVERAGE_AMOUNTS = [
  '1 Lakh (Rs 1,00,000)',
  '2 Lakhs (Rs 2,00,000)',
  '3 Lakhs (Rs 3,00,000)',
  '4 Lakhs (Rs 4,00,000)',
  '5 Lakhs (Rs 5,00,000)',
  '7 Lakhs (Rs 7,00,000)',
  '8 Lakhs (Rs 8,00,000)',
  '10 Lakhs (Rs 10,00,000)',
];

export const SELF_SUMMARY_ROWS = [
  ['Name (Gov. ID)', 'Alexandra R. Admin'],
  ['DOB', 'Apr 12, 1985'],
  ['Age', '41'],
  ['Mobile', '+1 (555) 010-0001'],
  ['Gender', 'Female'],
];

export const COVERAGE_SUMMARY_ROWS = [
  ['Sum insured', 'Rs 4,00,000'],
  ['Annual premium (est.)', 'Rs 1,206'],
];

export const POLICY_NAME = 'HealthFirst Plus Group Mediclaim Policy 2026';
export const POLICY_PROVIDER = 'HealthFirst Plus Group Mediclaim Policy';
export const POLICY_SHORT_NAME = 'HealthFirst Plus Mediclaim';
export const POLICY_PLAN = 'Family floater';
export const POLICY_VALIDITY = 'Activates after approval';

export const SELF_MEMBER = {
  id: 'self-member',
  name: 'Alexandra R. Admin',
  dob: 'Apr 12, 1985',
  gender: 'Female',
  relation: 'Employee (Self)',
};

export const BASE_MEMBER_PREMIUM = 860;
export const DEPENDENT_PREMIUM = 138;

export function getCoverageAmount(selectedCoverage) {
  const option = COVERAGE_AMOUNTS[Number(selectedCoverage) - 1];
  const matchedAmount = option?.match(/Rs ([\d,]+)/);

  return matchedAmount ? `₹${matchedAmount[1]}` : '₹3,00,000';
}

export function getAnnualPremium(memberCount) {
  return BASE_MEMBER_PREMIUM + Math.max(memberCount - 1, 0) * DEPENDENT_PREMIUM;
}

export function formatCurrency(amount) {
  return `₹${new Intl.NumberFormat('en-IN').format(amount)}`;
}

export function formatSubmissionDate(date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getInitials(name) {
  const safeName = typeof name === 'string' ? name : '';
  return safeName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function createReferenceId(date) {
  return `INS-${date.getFullYear()}-${String(date.getTime()).slice(-5)}`;
}
