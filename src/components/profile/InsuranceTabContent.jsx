import { TabsContent } from '@/components/ui/tabs';
import { InsuranceDetailsCard, InsuranceHeroCard } from './insurance-tab';
import InsuranceEnrollment from './InsuranceEnrollment';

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
        />
      </div>
    </TabsContent>
  );
}
