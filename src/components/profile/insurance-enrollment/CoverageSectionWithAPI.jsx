import { ChevronDown, Info } from 'lucide-react';
import { useActivePolicyDetails } from '@/hooks/useInsuranceGmiPolicy';

/**
 * Updated CoverageSection component that dynamically fetches coverage options and premiums from API
 * Uses TanStack Query for data fetching with automatic caching
 */
export function CoverageSectionWithAPI({ selectedCoverage, onCoverageChange, familyMembers = [] }) {
  const { data: policyData, isLoading, isError, error } = useActivePolicyDetails();

  const coverageOptions = policyData?.coverageOptions || [];
  const policyInfo = policyData?.policy || {};
  const premiumsByOption = policyData?.premiumsByOption || {};

  // Calculate estimated premium based on selected coverage and family members
  const calculateEstimatedPremium = () => {
    if (!selectedCoverage || !premiumsByOption[selectedCoverage]) {
      return 0;
    }

    let totalPremium = 0;
    const premiumsByAgeGroup = premiumsByOption[selectedCoverage];

    // Sum premiums for all family members in the selected coverage
    familyMembers.forEach((member) => {
      const memberAge = member.age || 0;

      // Find appropriate age group for this member
      Object.values(premiumsByAgeGroup).forEach((ageGroupData) => {
        if (
          memberAge >= ageGroupData.ageGroup.minAge &&
          memberAge <= ageGroupData.ageGroup.maxAge
        ) {
          // Find premium for this dependent type
          const premium = ageGroupData.premiums.find((p) => p.dependentType === member.relation);
          if (premium) {
            totalPremium += premium.premiumAmount;
          }
        }
      });
    });

    return totalPremium;
  };

  const estimatedPremium = calculateEstimatedPremium();
  const selectedCoverageOption = coverageOptions.find((c) => c.id === selectedCoverage);

  if (isError) {
    return (
      <section className="scroll-mt-28 rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-5">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 size-[13px] shrink-0 text-destructive" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-destructive">
              Unable to load coverage options
            </p>
            <p className="mt-1 text-xs text-destructive/80">
              {error?.message || 'Please try refreshing the page.'}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="enroll-section-coverage"
      className="scroll-mt-28 rounded-2xl border border-border bg-card px-6 py-5 shadow-sm"
      aria-labelledby="enroll-heading-coverage"
    >
      <div className="mb-4">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Step 1
        </p>
        <h2 id="enroll-heading-coverage" className="text-sm font-semibold text-foreground">
          Insurance coverage selection
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Choose the floater sum insured for{' '}
          <strong className="font-medium text-muted-foreground">
            {policyInfo.name || 'Group Mediclaim Policy'}
          </strong>
          . The same limit covers{' '}
          <strong className="font-medium text-muted-foreground">you and every dependent</strong> you
          save in this enrollment.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Coverage amount<span className="ml-0.5 text-destructive">*</span>
        </label>
        <div className="relative">
          <select
            value={selectedCoverage}
            onChange={(event) => onCoverageChange(event.target.value)}
            disabled={isLoading || isError}
            className="h-10 w-full appearance-none rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors hover:border-border focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="">{isLoading ? 'Loading coverage options...' : 'Select amount'}</option>
            {coverageOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} - {option.description}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-[14px] text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </div>

      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Tip: <strong className="font-semibold text-foreground">Floater policy</strong> - one shared
        sum insured that covers you and all enrolled family members together.
      </p>

      <div className="mt-4 rounded-xl border border-border bg-muted/40 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Applicable annual premium (estimate)
        </p>
        <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
          ₹{estimatedPremium.toLocaleString('en-IN')}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Based on <strong className="text-foreground">{familyMembers.length || 0}</strong>{' '}
          {familyMembers.length === 1 ? 'dependent' : 'dependents'} on this enrollment. Final
          payroll deduction follows HR rules. Corporate band (Essential / Plus / Premier) is derived
          from this amount for payroll - no extra step.
        </p>
      </div>

      {selectedCoverageOption && (
        <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
          <p className="text-xs text-primary">
            <strong>Selected Plan:</strong> {selectedCoverageOption.name}
          </p>
          <p className="text-[11px] text-primary/80 mt-1">{selectedCoverageOption.description}</p>
        </div>
      )}
    </section>
  );
}

/**
 * Backward compatible wrapper that uses the original component structure
 * but can be updated to use CoverageSectionWithAPI when ready
 */
export function CoverageSection({ selectedCoverage, onCoverageChange, familyMembers = [] }) {
  return <CoverageSectionWithAPI {...{ selectedCoverage, onCoverageChange, familyMembers }} />;
}
