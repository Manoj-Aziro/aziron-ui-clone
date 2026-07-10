import {
  useActivePolicyDetails,
  useEnrollmentPrefill,
  useMyEnrollment,
} from '@/hooks/useInsuranceGmiPolicy';
import {
  buildSubmittedViewFromMy,
  getSelfDetailsFromPrefill,
  pickSubmittedEnrollment,
} from './apiAdapters';
import SubmittedEnrollmentView from './SubmittedEnrollmentView';
import { DEV_ENV } from '@/constants';

export default function SubmittedEnrollmentFetcher({ policyAgentId = '' }) {
  const { data: policyData } = useActivePolicyDetails();
  const { data: prefillData } = useEnrollmentPrefill();
  const { data: myPayload, isLoading, isError, error } = useMyEnrollment();

  const selfDetails = getSelfDetailsFromPrefill(prefillData);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading submitted enrollment...</div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-sm text-destructive">
          {DEV_ENV ? error?.message : 'Unable to load details right now.'}
        </div>
      </div>
    );
  }

  if (!pickSubmittedEnrollment(myPayload || {})) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">No submitted enrollment found.</div>
      </div>
    );
  }

  const submission = buildSubmittedViewFromMy({
    myPayload: myPayload || {},
    selectedCoverage: '',
    familyMembers: [],
    submittedAt: new Date().toISOString(),
    selfDetails,
    policyData,
    prefillData,
  });

  return <SubmittedEnrollmentView submission={submission} policyAgentId={policyAgentId} />;
}
