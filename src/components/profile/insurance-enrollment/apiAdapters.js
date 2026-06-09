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
