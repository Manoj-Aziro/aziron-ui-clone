import { Navigate } from 'react-router-dom';

import SubmittedEnrollmentFetcher from '@/components/profile/insurance-enrollment/SubmittedEnrollmentFetcher';
import { useAgentConfig, usePendingEnrollmentStatus } from '@/hooks/useInsuranceGmiPolicy';

export default function ProfileInsuranceSubmitted() {
  const {
    data: pendingEnrollmentStatus,
    isPending: isQueryPending,
    fetchStatus,
  } = usePendingEnrollmentStatus();
  const { data: agentConfig, isPending: isAgentConfigLoading } = useAgentConfig();

  // Block rendering while fetching so the user never sees the wrong page
  if (isQueryPending || fetchStatus === 'fetching' || isAgentConfigLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading insurance details...</div>
      </div>
    );
  }

  const policyAgentId = agentConfig?.agent_id || '';

  // If enrollment window is still open, redirect to the overview page
  if (pendingEnrollmentStatus?.pending_enrollment) {
    return <Navigate to="/profile/insurance" replace />;
  }

  // If query errored or returned no data, don't land in the submitted page
  if (!pendingEnrollmentStatus) {
    return (
      <div className="h-full overflow-y-auto bg-background/70 p-2 md:p-3 lg:p-4">
        <div className="flex h-full w-full items-center justify-center">
          <div className="text-sm text-destructive">
            Unable to check enrollment status. Please try again later.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-background/70 p-2 md:p-3 lg:p-4">
      <SubmittedEnrollmentFetcher policyAgentId={policyAgentId} />
    </div>
  );
}
