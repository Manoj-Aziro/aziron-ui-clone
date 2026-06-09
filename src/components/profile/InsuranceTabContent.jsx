import { TabsContent } from '@/components/ui/tabs';
import { useEnrollmentPrefill } from '@/hooks/useInsuranceGmiPolicy';
import { InsuranceDetailsCard, InsuranceHeroCard } from './insurance-tab';
import InsuranceEnrollment from './InsuranceEnrollment';

const normalizeText = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

const pickDraftEnrollment = (enrollments = []) => {
  if (!Array.isArray(enrollments) || enrollments.length === 0) {
    return null;
  }
  return enrollments.find((item) => normalizeText(item?.status) === 'draft') || enrollments[0];
};

export default function InsuranceTabContent({
  displayName,
  showPolicyAssistant,
  setShowPolicyAssistant,
  showDeadlineInfo,
  setShowDeadlineInfo,
  setPolicyOpen,
  onContinueEnrollment,
  insuranceViewMode = 'overview',
  submittedEnrollmentId,
}) {
  const { data: prefillData } = useEnrollmentPrefill();
  const draftEnrollment = pickDraftEnrollment(prefillData?.enrollments);
  const enrollmentDeadline = draftEnrollment?.enrollment_deadline || '';
  const batchName = draftEnrollment?.batch_name || '';

  if (insuranceViewMode === 'enrollment') {
    return (
      <TabsContent value="insurance" className="m-0 bg-background/70 p-2 md:p-3 lg:p-4">
        <InsuranceEnrollment />
      </TabsContent>
    );
  }

  if (insuranceViewMode === 'submitted') {
    return (
      <TabsContent value="insurance" className="m-0 bg-background/70 p-2 md:p-3 lg:p-4">
        <InsuranceEnrollment showSubmittedOnly submittedEnrollmentId={submittedEnrollmentId} />
      </TabsContent>
    );
  }

  return (
    <TabsContent value="insurance" className="m-0 bg-background/70 p-2 md:p-3 lg:p-4">
      <div className="relative z-10 flex w-full flex-col gap-4 rounded-2xl px-3 py-3 lg:flex-row lg:gap-4 lg:px-4 lg:py-4">
        <InsuranceHeroCard
          showPolicyAssistant={showPolicyAssistant}
          setShowPolicyAssistant={setShowPolicyAssistant}
        />
        <InsuranceDetailsCard
          displayName={displayName}
          showDeadlineInfo={showDeadlineInfo}
          setShowDeadlineInfo={setShowDeadlineInfo}
          setPolicyOpen={setPolicyOpen}
          onContinueEnrollment={onContinueEnrollment}
          enrollmentDeadline={enrollmentDeadline}
          batchName={batchName}
        />
      </div>
    </TabsContent>
  );
}
