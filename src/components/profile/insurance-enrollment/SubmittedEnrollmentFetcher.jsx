import { useEffect, useState } from 'react';

import { useActivePolicyDetails, useEnrollmentPrefill } from '@/hooks/useInsuranceGmiPolicy';
import { fetchMyEnrollment } from '@/services/insuranceGmiService';
import { buildSubmittedViewFromMy, getSelfDetailsFromPrefill } from './apiAdapters';
import SubmittedEnrollmentView from './SubmittedEnrollmentView';

export default function SubmittedEnrollmentFetcher() {
  const [submission, setSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const { data: policyData } = useActivePolicyDetails();
  const { data: prefillData } = useEnrollmentPrefill();

  const selfDetails = getSelfDetailsFromPrefill(prefillData);

  useEffect(() => {
    let cancelled = false;
    const selectedCoverage = '';
    const familyMembers = [];

    const load = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await fetchMyEnrollment();
        const myPayload = response?.data || response || {};

        if (cancelled) return;

        setSubmission(
          buildSubmittedViewFromMy({
            myPayload,
            selectedCoverage,
            familyMembers,
            submittedAt: new Date().toISOString(),
            selfDetails,
            policyData,
          })
        );
      } catch {
        if (!cancelled) {
          setError('Unable to load submitted enrollment details right now.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-48 w-full items-center justify-center">
        <div className="text-sm text-muted-foreground">Loading submitted enrollment...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-48 w-full items-center justify-center">
        <div className="text-sm text-destructive">{error}</div>
      </div>
    );
  }

  return <SubmittedEnrollmentView submission={submission} />;
}
