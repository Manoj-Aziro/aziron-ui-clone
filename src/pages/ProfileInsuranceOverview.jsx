import { useState } from 'react';
import { Navigate, useNavigate, useOutletContext } from 'react-router-dom';

import InsuranceHeroCard from '@/components/profile/insurance-tab/InsuranceHeroCard';
import InsuranceDetailsCard from '@/components/profile/insurance-tab/InsuranceDetailsCard';
import {
  useAgentConfig,
  useEnrollmentPrefill,
  usePendingEnrollmentStatus,
} from '@/hooks/useInsuranceGmiPolicy';
import { useAuthUser } from '@/hooks/use-auth';
import { getDisplayName } from '@/utils/profile.utils';

export default function ProfileInsuranceOverview() {
  const navigate = useNavigate();
  const { setPolicyOpen } = useOutletContext();
  const authUser = useAuthUser();
  const { data: prefillData, isPending: isPrefillLoading } = useEnrollmentPrefill();
  const {
    data: pendingEnrollmentStatus,
    isPending: isQueryPending,
    fetchStatus,
  } = usePendingEnrollmentStatus();
  const { data: agentConfig, isPending: isAgentConfigLoading } = useAgentConfig();

  const [showPolicyAssistant, setShowPolicyAssistant] = useState(false);
  const [showDeadlineInfo, setShowDeadlineInfo] = useState(false);

  const isPendingEnrollment = Boolean(pendingEnrollmentStatus?.pending_enrollment);
  const hasEnrollmentId = Boolean(pendingEnrollmentStatus?.enrollment_id);

  const policyAgentId = agentConfig?.agent_id || '';

  // Block rendering while fetching
  if (isQueryPending || fetchStatus === 'fetching' || isAgentConfigLoading || isPrefillLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading insurance details...</div>
      </div>
    );
  }

  // If enrollment window is closed and user has a submitted enrollment, redirect to submitted
  if (!isPendingEnrollment && hasEnrollmentId) {
    return <Navigate to="/profile/insurance/submitted" replace />;
  }

  const displayName = getDisplayName(authUser);
  const draft = prefillData?.enrollments?.[0] || {};
  const enrollmentDeadline = draft?.enrollment_deadline || '';
  const batchName = draft?.batch_name || '';
  const policyName = draft?.policy?.name || prefillData?.policy?.name || 'Group Mediclaim Policy';
  const selfCoverageAmount = prefillData?.self_coverage?.sum_insured_amount;
  const dependentCount = (prefillData?.existing_dependents || []).length;

  return (
    <div className="h-full overflow-y-auto bg-background/70 p-2 sm:p-3 lg:overflow-hidden lg:p-4">
      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-[1500px] flex-col gap-3 lg:h-full lg:min-h-0 lg:flex-row lg:items-stretch lg:gap-4">
        <InsuranceHeroCard
          showPolicyAssistant={showPolicyAssistant}
          setShowPolicyAssistant={setShowPolicyAssistant}
          policyName={policyName}
          policyAgentId={policyAgentId}
        />
        <InsuranceDetailsCard
          displayName={displayName}
          showDeadlineInfo={showDeadlineInfo}
          setShowDeadlineInfo={setShowDeadlineInfo}
          setPolicyOpen={setPolicyOpen}
          onContinueEnrollment={() => navigate('/profile/insurance/enrollment')}
          enrollmentDeadline={enrollmentDeadline}
          batchName={batchName}
          policyName={policyName}
          selfCoverageAmount={selfCoverageAmount}
          dependentCount={dependentCount}
        />
      </div>
    </div>
  );
}
