export const SELF_FIELDS = [
  { label: 'Date of Birth', value: '-' },
  { label: 'Age', value: '-' },
  { label: 'Premium', value: '-' },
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

export const SELF_SUMMARY_ROWS = [
  ['Name (Gov. ID)', '-'],
  ['DOB', '-'],
  ['Age', '-'],
  ['Mobile', '-'],
  ['Premium', '-'],
];

export const SELF_MEMBER = {
  id: 'self-member',
  name: '-',
  dob: '-',
  gender: '-',
  relation: 'Employee (Self)',
};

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
