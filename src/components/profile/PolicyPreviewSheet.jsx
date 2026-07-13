import { ArrowRight, CheckCircle2 } from 'lucide-react';
import PropTypes from 'prop-types';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useEnrollmentPrefill } from '@/hooks/useInsuranceGmiPolicy';
import { POLICY } from '@/constants/profile.constants';

export default function PolicyPreviewSheet({ policyOpen, setPolicyOpen, handleProceed }) {
  const { data: prefillData } = useEnrollmentPrefill();

  const policyName =
    prefillData?.enrollments?.[0]?.policy?.name || prefillData?.policy?.name || POLICY.name;

  const sumInsuredAmount = prefillData?.self_coverage?.sum_insured_amount;
  const sumInsured = sumInsuredAmount
    ? `₹${Number(sumInsuredAmount).toLocaleString('en-IN')}`
    : POLICY.sumInsured;

  const premiumAmount = prefillData?.self_coverage?.premium_amount;
  const premium = Number.isFinite(premiumAmount)
    ? `₹${Math.round(premiumAmount).toLocaleString('en-IN')}/yr`
    : POLICY.premiumRange;

  const networkHospitals = prefillData?.policy?.network_hospitals || POLICY.networkHospitals;

  const policySummaryMetrics = [
    { label: 'Sum Insured', value: sumInsured },
    { label: 'Premium', value: premium },
    { label: 'Hospitals', value: networkHospitals },
  ];

  return (
    <Sheet open={policyOpen} onOpenChange={setPolicyOpen}>
      <SheetContent side="right" className="w-full sm:max-w-[520px] overflow-y-auto p-0 gap-0">
        <SheetHeader className="shrink-0 border-b border-border px-6 py-4 text-left">
          <SheetTitle className="text-base font-semibold text-foreground">
            Policy Preview
          </SheetTitle>
          <p className="text-sm text-muted-foreground mt-0.5">{policyName}</p>
        </SheetHeader>
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {policySummaryMetrics.map(({ label, value }) => (
              <div
                key={label}
                className="flex flex-col gap-1 rounded-2xl border border-border bg-muted px-4 py-3"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {label}
                </span>
                <span className="text-sm font-bold text-foreground">{value}</span>
              </div>
            ))}
          </div>

          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              What&apos;s covered
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {POLICY.coverageTypes.map(({ icon: Icon, label, desc, color, bg }) => (
                <div
                  key={label}
                  className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4"
                >
                  <div
                    className="size-8 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: bg }}
                  >
                    <Icon size={15} style={{ color }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">{label}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Key highlights
            </p>
            <div className="space-y-2">
              {POLICY.highlights.map((highlight) => (
                <div key={highlight} className="flex items-start gap-2.5">
                  <CheckCircle2 size={13} className="text-success flex-shrink-0 mt-0.5" />
                  <span className="text-sm text-muted-foreground leading-relaxed">{highlight}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPolicyOpen(false);
              handleProceed();
            }}
            className="w-full h-12 rounded-2xl text-sm font-semibold text-white flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
            style={{
              background: 'linear-gradient(173.46deg, var(--primary) 0%, var(--chart-4) 100%)',
            }}
          >
            Continue Enrollment <ArrowRight size={15} />
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

PolicyPreviewSheet.propTypes = {
  policyOpen: PropTypes.bool.isRequired,
  setPolicyOpen: PropTypes.func.isRequired,
  handleProceed: PropTypes.func.isRequired,
};
