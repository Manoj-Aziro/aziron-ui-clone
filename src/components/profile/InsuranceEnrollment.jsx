import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import {
  useActivePolicyDetails,
  useEnrollmentPrefill,
  GMI_ENROLLMENT_PREFILL_QUERY_KEY,
  usePendingEnrollmentStatus,
  GMI_PENDING_ENROLLMENT_QUERY_KEY,
} from '@/hooks/useInsuranceGmiPolicy';
import {
  fetchMyEnrollment,
  saveEnrollmentDraft,
  submitEnrollment,
} from '@/services/insuranceGmiService';
import {
  ConsentAndActions,
  CoverageSection,
  EnrollmentDeadline,
  EnrollmentHeader,
  FamilySection,
  MobileSummaryButton,
  ReviewConfirmModal,
  SelfInsuranceSection,
  StickySummary,
} from './insurance-enrollment';
import { Navigate, useNavigate } from 'react-router-dom';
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
    const match = /\d+/.exec(value);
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
    gender: normalizeText(member.gender) || '-',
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

const resolveCoverageIdFromEnrollment = (enrollment) => {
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

  return '';
};

const getDefaultCoverageFromPrefill = (prefillData) => {
  const selfCoverageId = prefillData?.self_coverage?.sum_insured_id;
  if (selfCoverageId) {
    return selfCoverageId;
  }

  const defaultOption = prefillData?.sum_insured_options?.find((opt) => opt.is_default);
  return defaultOption?.id || '';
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

const buildPrefillDraft = (prefillData) => {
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

  const enrollmentCoverage = resolveCoverageIdFromEnrollment(enrollment);
  const defaultCoverage = enrollmentCoverage || getDefaultCoverageFromPrefill(prefillData);

  return {
    selectedCoverage: defaultCoverage,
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
    gender: normalizeText(userData?.gender) || '-',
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

const formatCurrencyValue = (value) =>
  `₹${new Intl.NumberFormat('en-IN').format(Number(value || 0))}`;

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
    gender: normalizeText(member?.gender) || '-',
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
      gender: selfDetails?.gender || '-',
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

export default function InsuranceEnrollment({ showSubmittedOnly = false, submittedEnrollmentId }) {
  const navigate = useNavigate();
  // Fetch policy data with API
  const queryClient = useQueryClient();
  const { data: policyData } = useActivePolicyDetails();
  const { data: prefillData, isPending: isLoadingPrefill } = useEnrollmentPrefill();

  const [initialFamilyMembers, setInitialFamilyMembers] = useState([]);
  const [familyMembersSummary, setFamilyMembersSummary] = useState([]);
  const lastPrefillVersion = useRef(null);

  const [selectedCoverage, setSelectedCoverage] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [submittedEnrollment, setSubmittedEnrollment] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [premiumCalculationError] = useState('');
  const [_isLoadingSubmittedView, setIsLoadingSubmittedView] = useState(false);
  const [_submittedViewError, setSubmittedViewError] = useState('');
  const selectedEnrollment = pickDraftEnrollment(prefillData?.enrollments);
  const selfDetails = getSelfDetailsFromPrefill(prefillData);
  const userData = prefillData?.user_data || {};
  const selfSummaryRows = buildSelfSummaryRows(selfDetails);
  const enrollmentDeadline = selectedEnrollment?.enrollment_deadline || '';
  const batchName = selectedEnrollment?.batch_name || '';
  const batchMonth = prefillData?.enrollments?.[0]?.batch_month || '';
  const policyStartDate = selectedEnrollment?.policy_start_date || '';
  const policyEndDate = selectedEnrollment?.policy_end_date || '';
  const familySectionKey = initialFamilyMembers
    .map((member) => member?.id || `${member?.relation}-${member?.dob}`)
    .join('|');

  useEffect(() => {
    if (!prefillData) {
      return;
    }

    const prefillVersion =
      prefillData?.enrollments?.[0]?.updated_at || prefillData?.enrollments?.[0]?.created_at;
    if (prefillVersion === lastPrefillVersion.current) {
      return;
    }

    const prefillDraft = buildPrefillDraft(prefillData);

    if (prefillDraft.familyMembers.length > 0) {
      setInitialFamilyMembers(prefillDraft.familyMembers);
      setFamilyMembersSummary(prefillDraft.familyMembers);
    }

    if (prefillDraft.selectedCoverage) {
      setSelectedCoverage(prefillDraft.selectedCoverage);
    }

    lastPrefillVersion.current = prefillVersion;
  }, [policyData, prefillData]);

  const hasFamilyMember = familyMembersSummary.length > 0;
  const hasCoverage = selectedCoverage !== '';
  const enrollmentId = selectedEnrollment?.id;

  const sumInsuredOptions = prefillData?.sum_insured_options || [];
  const policyName = prefillData?.enrollments?.[0]?.policy?.name || '-';
  const policyYear = policyData?.policy?.expiryDate
    ? new Date(policyData.policy.expiryDate).getFullYear()
    : new Date().getFullYear();
  const selectedCoverageOption = sumInsuredOptions.find((item) => item.id === selectedCoverage);
  const selectedCoverageAmount = selectedCoverageOption?.amount;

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

  const { data: isPendingEnrollment, isPending } = usePendingEnrollmentStatus();

  const saveDraft = async (coverageId, members) => {
    if (!enrollmentId) {
      return;
    }

    const payload = {
      enrollment_id: enrollmentId,
      sum_insured_id: coverageId,
      self_sum_insured_id: coverageId,
      dependents: buildDraftDependentsPayload(members || familyMembersSummary),
    };

    await saveEnrollmentDraft(payload);
    queryClient.invalidateQueries({ queryKey: GMI_ENROLLMENT_PREFILL_QUERY_KEY });
  };

  const handleCoverageChange = (value) => {
    setSelectedCoverage(value);
    saveDraft(value).catch(() => {
      // Coverage draft is best-effort; UI already updated
    });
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
      self_sum_insured_id: selectedCoverage,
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
      setShowReviewModal(false);

      queryClient.invalidateQueries({ queryKey: GMI_PENDING_ENROLLMENT_QUERY_KEY });

      navigate('/profile/insurance/submitted');
    } catch (err) {
      const backendError = err?.response?.data?.error || err?.response?.data?.message;
      setSubmitError(backendError || 'Unable to submit enrollment right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isPending) {
    return (
      <div className="p-4 text-sm h-[80dvh] text-muted-foreground flex items-center justify-center">
        <p>Checking enrollment status...</p>
      </div>
    );
  }

  if (!isPendingEnrollment?.pending_enrollment) {
    return <Navigate to="/profile/insurance/submitted" replace />;
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 basis-0 flex-col max-h-[stretch] h-[-moz-available] h-[-webkit-fill-available] overflow-auto">
        <div className="flex min-h-0 w-full flex-1 flex-col" style={{ opacity: 1 }}>
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="space-y-4 px-3 pb-24 pt-4 sm:px-4 sm:pb-20 sm:pt-6 md:px-6">
              <EnrollmentHeader userData={userData} mobile={selfDetails?.mobile} />
              <EnrollmentDeadline
                enrollmentDeadline={enrollmentDeadline}
                batchName={batchName}
                batchMonth={batchMonth}
                policyStartDate={policyStartDate}
                policyEndDate={policyEndDate}
              />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_min(32%,380px)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-10 [container-type:height]">
                <div className="min-w-0 space-y-4">
                  <CoverageSection
                    coverageOptions={sumInsuredOptions}
                    isLoading={isLoadingPrefill}
                    selectedCoverage={selectedCoverage}
                    onCoverageChange={handleCoverageChange}
                    policyName={policyName}
                  />

                  <SelfInsuranceSection selfDetails={selfDetails} />

                  <FamilySection
                    key={familySectionKey}
                    initialFamilyMembers={initialFamilyMembers}
                    onFamilyMembersChange={setFamilyMembersSummary}
                    onSaveDraft={(members) => saveDraft(selectedCoverage, members)}
                    selectedCoverage={selectedCoverage}
                    enrollmentId={enrollmentId}
                  />

                  <ConsentAndActions
                    hasFamilyMember={hasFamilyMember}
                    hasCoverage={hasCoverage}
                    policyName={policyName}
                    policyYear={policyYear}
                    onSubmit={() => setShowReviewModal(true)}
                  />
                </div>

                <StickySummary
                  selectedCoverage={selectedCoverage}
                  familyMembers={familyMembersSummary}
                  selfSummaryRows={selfSummaryRows}
                  totalPremium={selectedEnrollment?.total_premium}
                  selectedCoverageAmount={selectedCoverageAmount}
                  policyName={policyName}
                />
              </div>

              {premiumCalculationError ? (
                <p className="text-xs font-medium text-destructive">{premiumCalculationError}</p>
              ) : null}

              <MobileSummaryButton
                selectedCoverage={selectedCoverage}
                familyMembers={familyMembersSummary}
                selfSummaryRows={selfSummaryRows}
                totalPremium={selectedEnrollment?.total_premium}
                selectedCoverageAmount={selectedCoverageAmount}
                policyName={policyName}
              />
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
        policyStartDate={policyStartDate}
        policyEndDate={policyEndDate}
        selfDetails={selfDetails}
        isSubmitting={isSubmitting}
        submitError={submitError}
        onConfirm={handleConfirmSubmit}
      />
    </>
  );
}
