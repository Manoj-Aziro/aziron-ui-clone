import {
  POLICY_PLAN,
  POLICY_PROVIDER,
  POLICY_VALIDITY,
  SELF_MEMBER,
  createReferenceId,
  formatCurrency,
  formatSubmissionDate,
  getAnnualPremium,
  getCoverageAmount,
} from './constants';

export function normalizeEnrollmentDraft(draft) {
  return {
    selectedCoverage: draft?.selectedCoverage ?? '',
    familyMembers: Array.isArray(draft?.familyMembers) ? draft.familyMembers : [],
  };
}

export function toEnrollmentPayload({ selectedCoverage, familyMembers, submittedAt }) {
  return {
    selectedCoverage,
    submittedAt: submittedAt.toISOString(),
    dependents: familyMembers.map((member) => ({
      relation: member.relation,
      name: member.name,
      dob: member.dob,
      age: member.age,
      gender: member.gender,
    })),
  };
}

const normalizeText = (value) => String(value || '').trim();
const normalizeDependentType = (value) => normalizeText(value).toLowerCase();

const toTitleCase = (value) => {
  const normalized = normalizeText(value);
  if (!normalized) {
    return '';
  }

  return normalized
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const formatDateForUi = (value) => {
  if (!value) {
    return '';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

const getAgeFromDate = (value) => {
  if (!value) {
    return null;
  }

  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) {
    return null;
  }

  const today = new Date();
  let years = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    years -= 1;
  }

  return years >= 0 ? years : null;
};

export function getSelfDetailsFromPrefill(prefillData) {
  const userData = prefillData?.user_data || {};
  const firstName = normalizeText(userData?.first_name);
  const lastName = normalizeText(userData?.last_name);
  const fullName = normalizeText([firstName, lastName].filter(Boolean).join(' '));
  const dobRaw = userData?.date_of_birth;
  const age = getAgeFromDate(dobRaw);

  return {
    name: fullName,
    mobile: normalizeText(prefillData?.mobile || userData?.mobile),
    dob: formatDateForUi(dobRaw),
    age,
    gender: normalizeText(userData?.gender) || 'Not specified',
  };
}

const pickSubmittedEnrollment = (payload) => {
  if (Array.isArray(payload?.enrollments) && payload.enrollments.length > 0) {
    return (
      payload.enrollments.find((item) => normalizeDependentType(item?.status) === 'submitted') ||
      payload.enrollments[0]
    );
  }

  if (payload?.enrollment && typeof payload.enrollment === 'object') {
    return payload.enrollment;
  }

  if (payload && typeof payload === 'object' && payload?.id) {
    return payload;
  }

  return null;
};

const toSubmittedMember = (member = {}, index = 0) => {
  const relation = normalizeText(member?.relationship || member?.relation || 'Dependent');
  return {
    id: member?.id || `${relation}-${index}`,
    name: normalizeText(member?.name) || 'Dependent',
    dob: formatDateForUi(member?.date_of_birth || member?.dob),
    gender: normalizeText(member?.gender) || 'Not specified',
    relation: toTitleCase(relation) || 'Dependent',
  };
};

const getSubmittedDependents = (enrollment = {}, fallbackMembers = []) => {
  const nested = Array.isArray(enrollment?.enrollment_dependents)
    ? enrollment.enrollment_dependents.map((item) => item?.dependent || item).filter(Boolean)
    : [];

  if (nested.length > 0) {
    return nested;
  }

  if (Array.isArray(enrollment?.dependents) && enrollment.dependents.length > 0) {
    return enrollment.dependents;
  }

  return fallbackMembers;
};

export function buildSubmittedViewFromMy({
  myPayload,
  selectedCoverage,
  familyMembers,
  submittedAt,
  selfDetails,
  policyData,
}) {
  const enrollment = pickSubmittedEnrollment(myPayload) || {};
  const dependentSource = getSubmittedDependents(enrollment, familyMembers);
  const members = [
    {
      id: 'self-member',
      name: selfDetails?.name || 'Employee',
      dob: selfDetails?.dob || '-',
      gender: selfDetails?.gender || 'Not specified',
      relation: 'Employee (Self)',
    },
    ...dependentSource.map((member, index) => toSubmittedMember(member, index)),
  ];

  const coverageAmountValue =
    enrollment?.sum_insured_amount ||
    enrollment?.coverage_amount ||
    policyData?.coverageOptions?.find((item) => item.id === selectedCoverage)?.amount ||
    0;

  const formatCurrencyValue = (value) =>
    `\u20B9${new Intl.NumberFormat('en-IN').format(Number(value || 0))}`;

  return {
    referenceId: enrollment?.id || `INS-${Date.now()}`,
    submittedOn: formatDateForUi(enrollment?.submitted_at) || formatDateForUi(submittedAt),
    premium: formatCurrencyValue(enrollment?.total_premium),
    coverageAmount: coverageAmountValue
      ? `\u20B9${Number(coverageAmountValue).toLocaleString('en-IN')}`
      : '\u20B90',
    members,
    provider: policyData?.policy?.name || POLICY_PROVIDER,
    validity: enrollment?.policy_end_date
      ? `Till ${formatDateForUi(enrollment.policy_end_date)}`
      : 'Activates after approval',
    plan: POLICY_PLAN,
  };
}

export function toSubmittedEnrollmentViewModel({
  selectedCoverage,
  familyMembers,
  submittedAt,
  referenceId,
  provider,
  validity,
  plan,
}) {
  const enrolledMembers = [
    SELF_MEMBER,
    ...familyMembers.map((member) => ({
      ...member,
      relation: member.relation,
    })),
  ];

  return {
    referenceId: referenceId || createReferenceId(submittedAt),
    submittedOn: formatSubmissionDate(submittedAt),
    premium: formatCurrency(getAnnualPremium(enrolledMembers.length)),
    coverageAmount: getCoverageAmount(selectedCoverage),
    members: enrolledMembers,
    provider: provider || POLICY_PROVIDER,
    validity: validity || POLICY_VALIDITY,
    plan: plan || POLICY_PLAN,
  };
}
