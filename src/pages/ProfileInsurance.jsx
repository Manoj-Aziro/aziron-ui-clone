import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';

import InsuranceTabContent from '@/components/profile/InsuranceTabContent';
import PolicyPreviewSheet from '@/components/profile/PolicyPreviewSheet';
import { useAuthUser } from '@/hooks/use-auth';
import { usePendingEnrollmentStatus } from '@/hooks/useInsuranceGmiPolicy';
import { getDisplayName } from '@/utils/profile.utils';

export default function ProfileInsurance() {
  const authUser = useAuthUser();
  const [showPolicyAssistant, setShowPolicyAssistant] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [showDeadlineInfo, setShowDeadlineInfo] = useState(false);
  const { data: pendingEnrollmentStatus, isLoading: isPendingEnrollmentLoading } =
    usePendingEnrollmentStatus();

  const isPendingEnrollment = Boolean(pendingEnrollmentStatus?.pending_enrollment);
  const pendingEnrollmentId = pendingEnrollmentStatus?.enrollment_id;
  const hasEnrollmentId = Boolean(pendingEnrollmentId);
  const canAccessInsuranceTab = isPendingEnrollment || hasEnrollmentId;

  const insuranceViewMode = isPendingEnrollment
    ? 'enrollment'
    : hasEnrollmentId
      ? 'submitted'
      : 'overview';

  const displayName = getDisplayName(authUser);

  useEffect(() => {
    if (!isPendingEnrollmentLoading && !canAccessInsuranceTab) {
      window.location.replace('/profile');
    }
  }, [canAccessInsuranceTab, isPendingEnrollmentLoading]);

  if (!isPendingEnrollmentLoading && !canAccessInsuranceTab) {
    return <Navigate to="/profile" replace />;
  }

  const handleProceed = () => {
    setPolicyOpen(false);
  };

  const handleContinueEnrollment = () => {
    // Already on insurance page, no navigation needed
  };

  return (
    <>
      <InsuranceTabContent
        displayName={displayName}
        showPolicyAssistant={showPolicyAssistant}
        setShowPolicyAssistant={setShowPolicyAssistant}
        showDeadlineInfo={showDeadlineInfo}
        setShowDeadlineInfo={setShowDeadlineInfo}
        setPolicyOpen={setPolicyOpen}
        onContinueEnrollment={handleContinueEnrollment}
        insuranceViewMode={insuranceViewMode}
        submittedEnrollmentId={pendingEnrollmentId}
      />

      <PolicyPreviewSheet
        policyOpen={policyOpen}
        setPolicyOpen={setPolicyOpen}
        handleProceed={handleProceed}
      />
    </>
  );
}
