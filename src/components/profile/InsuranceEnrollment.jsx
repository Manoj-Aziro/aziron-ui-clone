import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import {
  useActivePolicyDetails,
  useEnrollmentPrefill,
  GMI_ENROLLMENT_PREFILL_QUERY_KEY,
  usePendingEnrollmentStatus,
} from '@/hooks/useInsuranceGmiPolicy';
import {
  calculatePremiumFromApi,
  fetchMyEnrollment,
  saveEnrollmentDraft,
  submitEnrollment,
} from '@/services/insuranceGmiService';
import {
  ConsentAndActions,
  CoverageSection,
  DeadlineAlert,
  EnrollmentDeadline,
  EnrollmentHeader,
  FamilySection,
  MobileSummaryButton,
  normalizeEnrollmentDraft,
  ReviewConfirmModal,
  SelfInsuranceSection,
  StickySummary,
  SubmittedEnrollmentView,
} from './insurance-enrollment';
import { Navigate, redirect } from 'react-router-dom';
import { FAMILY_MEMBER_TYPES } from './insurance-enrollment/constants';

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

const parseAge = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const match = value.match(/\d+/);
    if (match) {
      return Number.parseInt(match[0], 10);
    }
  }

  return null;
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

const toIsoDate = (value) => {
  if (!value) {
    return '';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return parsed.toISOString().slice(0, 10);
};

const toDraftMember = (member = {}, index = 0) => {
  const relation = normalizeText(
    member.relationship || member.relation || member.dependent_type || member.type || 'Dependent'
  );
  const firstName = normalizeText(member.first_name);
  const lastName = normalizeText(member.last_name);
  const fullName =
    normalizeText(member.name) || normalizeText([firstName, lastName].filter(Boolean).join(' '));
  const dobValue = member.dob || member.date_of_birth;
  const parsedAge = parseAge(member.age);
  const age = Number.isFinite(parsedAge) ? parsedAge : getAgeFromDate(dobValue);

  const premiumAmount = member.premium_amount ?? member.premium ?? null;
  const premium = Number.isFinite(Number(premiumAmount)) ? Math.round(Number(premiumAmount)) : null;

  return {
    id: member.id || `${relation || 'dependent'}-${index}`,
    relation: toTitleCase(relation) || 'Dependent',
    dependentType: normalizeDependentType(member.dependent_type || member.relationship || relation),
    name: fullName || 'Dependent',
    dob: toIsoDate(dobValue),
    age,
    gender: normalizeText(member.gender) || 'Not specified',
    premium,
  };
};

const pickDraftEnrollment = (enrollments = []) => {
  if (!Array.isArray(enrollments) || enrollments.length === 0) {
    return null;
  }

  return (
    enrollments.find((item) => normalizeDependentType(item?.status) === 'draft') || enrollments[0]
  );
};

const resolveCoverageIdFromEnrollment = (enrollment, policyData) => {
  if (!enrollment) {
    return '';
  }

  const directCoverageId =
    enrollment.sum_insured_id ||
    enrollment.self_sum_insured_id ||
    enrollment.coverage_id ||
    enrollment.selected_coverage;

  if (directCoverageId) {
    return directCoverageId;
  }

  const rawAmount =
    enrollment.sum_insured_amount ||
    enrollment.self_sum_insured_amount ||
    enrollment.coverage_amount ||
    enrollment.amount;
  const amount = Number(rawAmount);

  if (!Number.isFinite(amount) || !Array.isArray(policyData?.coverageOptions)) {
    return '';
  }

  const matchedCoverage = policyData.coverageOptions.find(
    (option) => Number(option?.amount) === amount
  );
  return matchedCoverage?.id || '';
};

const getEnrollmentDependents = (enrollment) => {
  if (!Array.isArray(enrollment?.enrollment_dependents)) {
    return [];
  }

  return enrollment.enrollment_dependents
    .map((item) => {
      const dependent = item?.dependent || item;
      if (dependent && item?.premium_amount != null) {
        dependent.premium_amount = item.premium_amount;
      }
      return dependent;
    })
    .filter(Boolean);
};

const dedupeDraftMembers = (members) => {
  const seen = new Set();

  return members.filter((member) => {
    const dedupeKey =
      normalizeText(member?.id) ||
      [
        normalizeDependentType(member?.dependentType ?? member?.relation),
        normalizeText(member?.name),
        normalizeText(member?.dob),
      ].join('|');

    if (!dedupeKey || seen.has(dedupeKey)) {
      return false;
    }

    seen.add(dedupeKey);
    return true;
  });
};

const buildPrefillDraft = (prefillData, policyData) => {
  const enrollment = pickDraftEnrollment(prefillData?.enrollments);

  const rawDependents = [
    // Enrollment-specific dependents (pro-rated premiums) take priority
    ...getEnrollmentDependents(enrollment),
    ...(Array.isArray(prefillData?.existing_dependents) ? prefillData.existing_dependents : []),
    ...(Array.isArray(prefillData?.dependents) ? prefillData.dependents : []),
    ...(Array.isArray(enrollment?.dependents) ? enrollment.dependents : []),
    ...(Array.isArray(enrollment?.family_members) ? enrollment.family_members : []),
  ];

  const familyMembers = dedupeDraftMembers(
    rawDependents.map((member, index) => toDraftMember(member, index))
  );

  return {
    selectedCoverage: resolveCoverageIdFromEnrollment(enrollment, policyData),
    familyMembers,
  };
};

const getSelfDetailsFromPrefill = (prefillData) => {
  const userData = prefillData?.user_data || {};
  const firstName = normalizeText(userData?.first_name);
  const lastName = normalizeText(userData?.last_name);
  const fullName = normalizeText([firstName, lastName].filter(Boolean).join(' '));
  const dobRaw = userData?.date_of_birth;
  const age = getAgeFromDate(dobRaw);
  const selfPremium = Number(prefillData?.self_coverage?.premium_amount);

  return {
    name: fullName,
    mobile: normalizeText(prefillData?.mobile || userData?.mobile),
    dob: formatDateForUi(dobRaw),
    age,
    gender: normalizeText(userData?.gender) || 'Not specified',
    premium: Number.isFinite(selfPremium) ? Math.round(selfPremium) : null,
  };
};

const buildSelfSummaryRows = (selfDetails) => {
  return [
    ['Name (Gov. ID)', selfDetails?.name || '-'],
    ['DOB', selfDetails?.dob || '-'],
    ['Age', Number.isFinite(selfDetails?.age) ? String(selfDetails.age) : '-'],
    ['Mobile', selfDetails?.mobile || '-'],
    [
      'Premium',
      Number.isFinite(selfDetails?.premium)
        ? `₹${selfDetails.premium.toLocaleString('en-IN')}`
        : '-',
    ],
  ];
};

const buildDraftDependentsPayload = (familyMembers = []) => {
  if (!Array.isArray(familyMembers)) {
    return [];
  }

  return familyMembers
    .map((member) => {
      const memberType = FAMILY_MEMBER_TYPES.find(
        (t) => t.label.toLowerCase() === normalizeDependentType(member?.relation)
      );

      const dependent = {
        name: normalizeText(member?.name),
        relationship: memberType?.relationship || normalizeDependentType(member?.relation),
        date_of_birth: toIsoDate(member?.dob),
        gender: (memberType?.gender || '').trim().toLowerCase(),
      };

      if (Number.isFinite(member?.premium)) {
        dependent.premium = member.premium;
      }

      return dependent;
    })
    .filter((member) => member.name && member.relationship && member.date_of_birth);
};

const buildPremiumCalculationPayload = ({ enrollmentId, selectedCoverage, familyMembers }) => {
  return {
    enrollment_id: enrollmentId,
    sum_insured_id: selectedCoverage,
    dependents: buildDraftDependentsPayload(familyMembers),
  };
};

const formatCurrencyValue = (value) =>
  `₹${new Intl.NumberFormat('en-IN').format(Number(value || 0))}`;

const COVERAGE_DRAFT_KEY = 'gmi_coverage_draft';

const getLocalCoverageDraft = () => {
  try {
    return window.localStorage.getItem(COVERAGE_DRAFT_KEY) || '';
  } catch {
    return '';
  }
};

const setLocalCoverageDraft = (value) => {
  try {
    if (value) {
      window.localStorage.setItem(COVERAGE_DRAFT_KEY, value);
    } else {
      window.localStorage.removeItem(COVERAGE_DRAFT_KEY);
    }
  } catch {
    // ignore
  }
};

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

const buildSubmittedViewFromMy = ({
  myPayload,
  selectedCoverage,
  familyMembers,
  submittedAt,
  selfDetails,
  policyData,
}) => {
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

  return {
    referenceId: enrollment?.id || `INS-${Date.now()}`,
    submittedOn: formatDateForUi(enrollment?.submitted_at) || formatDateForUi(submittedAt),
    premium: formatCurrencyValue(enrollment?.total_premium),
    coverageAmount: coverageAmountValue
      ? `₹${Number(coverageAmountValue).toLocaleString('en-IN')}`
      : '₹0',
    members,
    provider: policyData?.policy?.name || 'HealthFirst Plus Group Mediclaim Policy',
    validity: enrollment?.policy_end_date
      ? `Till ${formatDateForUi(enrollment.policy_end_date)}`
      : 'Activates after approval',
    plan: 'Family floater',
  };
};

export default function InsuranceEnrollment({
  initialDraft,
  showSubmittedOnly = false,
  submittedEnrollmentId,
}) {
  // Fetch policy data with API
  const queryClient = useQueryClient();
  const { data: policyData, isLoading } = useActivePolicyDetails();
  const { data: prefillData } = useEnrollmentPrefill();
  const draft = normalizeEnrollmentDraft(initialDraft);
  const hasHydratedPrefill = useRef(false);

  const [initialFamilyMembers, setInitialFamilyMembers] = useState(draft.familyMembers);
  const [familyMembersSummary, setFamilyMembersSummary] = useState(draft.familyMembers);
  const [selectedCoverage, setSelectedCoverage] = useState(
    getLocalCoverageDraft() || draft.selectedCoverage
  );
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [submittedEnrollment, setSubmittedEnrollment] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [saveDraftError, setSaveDraftError] = useState('');
  const [saveDraftSuccess, setSaveDraftSuccess] = useState('');
  const [premiumCalculation, setPremiumCalculation] = useState(null);
  const [isCalculatingPremium, setIsCalculatingPremium] = useState(false);
  const [premiumCalculationError, setPremiumCalculationError] = useState('');
  const [isLoadingSubmittedView, setIsLoadingSubmittedView] = useState(false);
  const [submittedViewError, setSubmittedViewError] = useState('');
  const selectedEnrollment = pickDraftEnrollment(prefillData?.enrollments);
  const selfDetails = getSelfDetailsFromPrefill(prefillData);
  const userData = prefillData?.user_data || {};
  const selfSummaryRows = buildSelfSummaryRows(selfDetails);
  const enrollmentDeadline = selectedEnrollment?.enrollment_deadline || '';
  const batchName = selectedEnrollment?.batch_name || '';
  const familySectionKey = initialFamilyMembers
    .map((member) => member?.id || `${member?.relation}-${member?.dob}`)
    .join('|');

  useEffect(() => {
    if (!prefillData || hasHydratedPrefill.current) {
      return;
    }

    const prefillDraft = buildPrefillDraft(prefillData, policyData);

    if (prefillDraft.familyMembers.length > 0) {
      setInitialFamilyMembers(prefillDraft.familyMembers);
      setFamilyMembersSummary(prefillDraft.familyMembers);
    }

    const localCoverage = getLocalCoverageDraft();
    if (localCoverage) {
      setSelectedCoverage(localCoverage);
    } else if (prefillDraft.selectedCoverage) {
      setSelectedCoverage(prefillDraft.selectedCoverage);
    }

    hasHydratedPrefill.current = true;
  }, [policyData, prefillData]);

  const hasFamilyMember = familyMembersSummary.length > 0;
  const hasCoverage = selectedCoverage !== '';
  const enrollmentId = selectedEnrollment?.id;
  const selectedCoverageOption = policyData?.coverageOptions?.find(
    (item) => item.id === selectedCoverage
  );
  const selectedCoverageAmount = selectedCoverageOption?.amount;
  const policyName = policyData?.policy?.name;

  useEffect(() => {
    if (!showSubmittedOnly || submittedEnrollment || !submittedEnrollmentId) {
      return;
    }

    let isCancelled = false;

    const loadSubmittedEnrollment = async () => {
      try {
        setIsLoadingSubmittedView(true);
        setSubmittedViewError('');

        const myResponse = await fetchMyEnrollment();
        const myPayload = myResponse?.data || myResponse || {};

        if (isCancelled) {
          return;
        }

        setSubmittedEnrollment(
          buildSubmittedViewFromMy({
            myPayload,
            selectedCoverage,
            familyMembers: familyMembersSummary,
            submittedAt: new Date().toISOString(),
            selfDetails,
            policyData,
          })
        );
      } catch {
        if (!isCancelled) {
          setSubmittedViewError('Unable to load submitted enrollment details right now.');
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingSubmittedView(false);
        }
      }
    };

    loadSubmittedEnrollment();

    return () => {
      isCancelled = true;
    };
  }, [
    familyMembersSummary,
    policyData,
    selectedCoverage,
    selfDetails,
    showSubmittedOnly,
    submittedEnrollment,
    submittedEnrollmentId,
  ]);

  useEffect(() => {
    if (!selectedCoverage || !enrollmentId) {
      setPremiumCalculation(null);
      setPremiumCalculationError('');
      return;
    }

    let isCancelled = false;

    const calculatePremium = async () => {
      try {
        setIsCalculatingPremium(true);
        setPremiumCalculationError('');

        const payload = buildPremiumCalculationPayload({
          enrollmentId,
          selectedCoverage,
          familyMembers: familyMembersSummary,
        });

        const response = await calculatePremiumFromApi(payload);
        if (!isCancelled) {
          setPremiumCalculation(response?.data || response || null);
        }
      } catch {
        if (!isCancelled) {
          setPremiumCalculation(null);
          setPremiumCalculationError('Unable to calculate premium right now.');
        }
      } finally {
        if (!isCancelled) {
          setIsCalculatingPremium(false);
        }
      }
    };

    calculatePremium();

    return () => {
      isCancelled = true;
    };
  }, [selectedCoverage, familyMembersSummary, enrollmentId]);

  const { data: isPendingEnrollment, isPending } = usePendingEnrollmentStatus();

  const handleCoverageChange = (value) => {
    setSelectedCoverage(value);
    setLocalCoverageDraft(value);
  };

  const handleSaveDraft = async () => {
    if (!enrollmentId) {
      setSaveDraftSuccess('');
      setSaveDraftError('Unable to save draft: enrollment id is missing.');
      return;
    }

    const payload = {
      enrollment_id: enrollmentId,
      sum_insured_id: selectedCoverage,
      self_sum_insured_id: selectedCoverage,
      dependents: buildDraftDependentsPayload(familyMembersSummary),
    };

    try {
      setIsSavingDraft(true);
      setSaveDraftError('');
      setSaveDraftSuccess('');
      await saveEnrollmentDraft(payload);
      setSaveDraftSuccess('Draft saved successfully.');
      queryClient.invalidateQueries({ queryKey: GMI_ENROLLMENT_PREFILL_QUERY_KEY });
    } catch {
      setSaveDraftError('Unable to save draft right now. Please try again.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleConfirmSubmit = async () => {
    const submittedAt = new Date().toISOString();

    if (!enrollmentId) {
      setSubmitError('Unable to submit enrollment: enrollment id is missing.');
      return;
    }

    const payload = {
      enrollment_id: enrollmentId,
      sum_insured_id: selectedCoverage,
      dependents: buildDraftDependentsPayload(familyMembersSummary),
    };

    try {
      setIsSubmitting(true);
      setSubmitError('');

      await submitEnrollment(payload);
      const myResponse = await fetchMyEnrollment();
      const myPayload = myResponse?.data || myResponse || {};

      setSubmittedEnrollment(
        buildSubmittedViewFromMy({
          myPayload,
          selectedCoverage,
          familyMembers: familyMembersSummary,
          submittedAt,
          selfDetails,
          policyData,
        })
      );
      setLocalCoverageDraft('');
      setShowReviewModal(false);
    } catch {
      setSubmitError('Unable to submit enrollment right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isPending) {
    return <div className="p-4 text-sm text-muted-foreground">Checking enrollment status...</div>;
  }

  if (!isPendingEnrollment?.pending_enrollment) {
    return <Navigate to="/profile/insurance/submitted" replace />;
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 basis-0 flex-col">
        <div className="flex min-h-0 w-full flex-1 flex-col" style={{ opacity: 1 }}>
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="mx-auto max-w-[1320px] space-y-4 px-3 pb-24 pt-4 sm:px-4 sm:pb-20 sm:pt-6 md:px-6">
              <EnrollmentHeader userData={userData} mobile={selfDetails?.mobile} />
              <EnrollmentDeadline enrollmentDeadline={enrollmentDeadline} batchName={batchName} />
              {/* <DeadlineAlert /> */}

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_min(32%,380px)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-10">
                <div className="min-w-0 space-y-4">
                  <CoverageSection
                    policyData={policyData}
                    isLoadingPolicy={isLoading}
                    selectedCoverage={selectedCoverage}
                    onCoverageChange={handleCoverageChange}
                  />

                  <SelfInsuranceSection selfDetails={selfDetails} />

                  <FamilySection
                    key={familySectionKey}
                    initialFamilyMembers={initialFamilyMembers}
                    onFamilyMembersChange={setFamilyMembersSummary}
                    selectedCoverage={selectedCoverage}
                    enrollmentId={enrollmentId}
                  />

                  <ConsentAndActions
                    hasFamilyMember={hasFamilyMember}
                    hasCoverage={hasCoverage}
                    onSaveDraft={handleSaveDraft}
                    isSavingDraft={isSavingDraft}
                    saveDraftError={saveDraftError}
                    saveDraftSuccess={saveDraftSuccess}
                    onSubmit={() => setShowReviewModal(true)}
                  />
                </div>
                <StickySummary
                  policyData={policyData}
                  isLoadingPolicy={isLoading}
                  selectedCoverage={selectedCoverage}
                  familyMembers={familyMembersSummary}
                  selfSummaryRows={selfSummaryRows}
                  premiumCalculation={premiumCalculation}
                  isCalculatingPremium={isCalculatingPremium}
                />
              </div>

              {premiumCalculationError ? (
                <p className="text-xs font-medium text-destructive">{premiumCalculationError}</p>
              ) : null}

              <MobileSummaryButton />
            </div>
          </div>
        </div>
      </div>

      <ReviewConfirmModal
        isOpen={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        familyMembers={familyMembersSummary}
        selectedCoverageAmount={selectedCoverageAmount}
        policyName={policyName}
        selfDetails={selfDetails}
        premiumCalculation={premiumCalculation}
        isSubmitting={isSubmitting}
        submitError={submitError}
        onConfirm={handleConfirmSubmit}
      />
    </>
  );
}
