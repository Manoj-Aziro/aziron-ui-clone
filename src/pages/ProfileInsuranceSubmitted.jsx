import { Navigate } from 'react-router-dom';

import SubmittedEnrollmentFetcher from '@/components/profile/insurance-enrollment/SubmittedEnrollmentFetcher';
import { usePendingEnrollmentStatus } from '@/hooks/useInsuranceGmiPolicy';

export default function ProfileInsuranceSubmitted() {
  const {
    data: isPendingEnrollment,
    isPending: isQueryPending,
    fetchStatus,
  } = usePendingEnrollmentStatus();

  // Block rendering while fetching so the user never sees the wrong page
  if (isQueryPending || fetchStatus === 'fetching') {
    return (
      <div className="flex h-48 w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading insurance details...</div>
      </div>
    );
  }

  console.log('Pending enrollment status:', isPendingEnrollment);

  // If enrollment window is still open, redirect to the overview page
  if (isPendingEnrollment.pending_enrollment) {
    return <Navigate to="/profile/insurance" replace />;
  }

  return (
    <div className="m-0 bg-background/70 p-2 md:p-3 lg:p-4">
      <SubmittedEnrollmentFetcher />
    </div>
  );
}
