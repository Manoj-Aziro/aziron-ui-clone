import { createReferenceId, formatSubmissionDate } from './constants';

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
    gender: normalizeText(userData?.gender) || '-',
  };
}

export const pickSubmittedEnrollment = (payload) => {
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
  const relation = normalizeText(member?.relationship || member?.relation);
  return {
    id: member?.id || `${relation || 'member'}-${index}`,
    name: normalizeText(member?.name) || '-',
    dob: formatDateForUi(member?.date_of_birth || member?.dob) || '-',
    gender: normalizeText(member?.gender) || '-',
    relation: toTitleCase(relation) || '-',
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

export function getSumInsuredAmountFromPrefill(prefillData, coverageId) {
  if (!coverageId || !prefillData) {
    return null;
  }

  const option = prefillData?.sum_insured_options?.find((opt) => opt.id === coverageId);
  return option?.amount ?? null;
}

export function buildSubmittedViewFromMy({
  myPayload,
  selectedCoverage,
  familyMembers,
  submittedAt,
  selfDetails,
  policyData,
  prefillData,
}) {
  const enrollment = pickSubmittedEnrollment(myPayload) || {};
  const dependentSource = getSubmittedDependents(enrollment, familyMembers);
  const members = [
    {
      id: 'self-member',
      name: selfDetails?.name || 'Employee',
      dob: selfDetails?.dob || '-',
      gender: selfDetails?.gender || '-',
      relation: 'Employee (Self)',
    },
    ...dependentSource.map((member, index) => toSubmittedMember(member, index)),
  ];

  const enrollmentCoverageId =
    enrollment?.self_sum_insured_id || enrollment?.sum_insured_id || selectedCoverage;

  const coverageAmountValue =
    enrollment?.sum_insured_amount ||
    enrollment?.coverage_amount ||
    getSumInsuredAmountFromPrefill(prefillData, enrollmentCoverageId) ||
    policyData?.coverageOptions?.find((item) => item.id === enrollmentCoverageId)?.amount ||
    0;

  const formatCurrencyValue = (value) =>
    `\u20B9${new Intl.NumberFormat('en-IN').format(Number(value || 0))}`;

  return {
    referenceId: enrollment?.id || `INS-${Date.now()}`,
    submittedOn: formatDateForUi(enrollment?.submitted_at) || formatDateForUi(submittedAt),
    premium: formatCurrencyValue(enrollment?.total_premium),
    coverageAmount: coverageAmountValue
      ? `\u20B9${Number(coverageAmountValue).toLocaleString('en-IN')}`
      : '-',
    members,
    provider: policyData?.policy?.name || '-',
    policyStartDate: formatDateForUi(enrollment?.policy_start_date),
    validity: enrollment?.policy_end_date
      ? `Till ${formatDateForUi(enrollment.policy_end_date)}`
      : '-',
    plan: enrollment?.policy?.name || policyData?.policy?.name || '-',
  };
}

export function toSubmittedEnrollmentViewModel({
  familyMembers,
  submittedAt,
  referenceId,
  provider,
  validity,
  plan,
  selfDetails,
}) {
  const enrolledMembers = [
    {
      id: 'self-member',
      name: selfDetails?.name || '-',
      dob: selfDetails?.dob || '-',
      gender: selfDetails?.gender || '-',
      relation: 'Employee (Self)',
    },
    ...familyMembers.map((member) => ({
      ...member,
      relation: member.relation,
    })),
  ];

  return {
    referenceId: referenceId || createReferenceId(submittedAt),
    submittedOn: formatSubmissionDate(submittedAt),
    premium: '-',
    coverageAmount: '-',
    members: enrolledMembers,
    provider: provider || '-',
    validity: validity || '-',
    plan: plan || '-',
  };
}
