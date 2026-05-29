import { useState } from 'react';

import { CircleCheck, Shield, X } from 'lucide-react';

import {
  BASE_MEMBER_PREMIUM,
  DEPENDENT_PREMIUM,
  POLICY_NAME,
  formatCurrency,
  getAnnualPremium,
} from './constants';
import { getDisplayRelation } from './EnrollmentFormSections';

export default function ReviewConfirmModal({
  isOpen,
  onClose,
  familyMembers,
  selectedCoverageAmount,
  policyName,
  selfDetails,
  premiumCalculation,
  isSubmitting = false,
  submitError = '',
  onConfirm,
}) {
  const [confirmChecked, setConfirmChecked] = useState(false);

  if (!isOpen) return null;

  const apiSelfPremium = Number(premiumCalculation?.self?.premium);
  const apiDependents = Array.isArray(premiumCalculation?.dependents)
    ? premiumCalculation.dependents
    : [];
  const hasApiDependentPremiums = apiDependents.length > 0;

  const dependentRows = hasApiDependentPremiums
    ? apiDependents.map((dependent, index) => ({
        id: `api-dependent-${index}`,
        name: dependent?.dependent_name || 'Dependent',
        meta: dependent?.age_group || '-',
        relation: dependent?.relationship || 'Dependent',
        premium: Number(dependent?.premium || 0),
      }))
    : familyMembers.map((member) => ({
        id: member.id,
        name: member.name,
        meta: `${member.dob || '-'}`, // · ${member.gender || '-'}`,
        relation: member.relation,
        premium: DEPENDENT_PREMIUM,
      }));

  const totalMembers = dependentRows.length + 1;
  const totalPremium = Number.isFinite(Number(premiumCalculation?.total_premium))
    ? Number(premiumCalculation?.total_premium)
    : getAnnualPremium(totalMembers);
  const resolvedPolicyName = policyName || POLICY_NAME;
  const resolvedCoverageAmount = Number.isFinite(Number(selectedCoverageAmount))
    ? formatCurrency(Number(selectedCoverageAmount))
    : '₹3,00,000';

  const handleClose = () => {
    setConfirmChecked(false);
    onClose();
  };

  const handleConfirm = () => {
    if (!confirmChecked) {
      return;
    }

    setConfirmChecked(false);
    onConfirm();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-[600px] rounded-3xl bg-card shadow-2xl">
        <div className="flex items-start justify-between border-b border-border px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="flex size-8 items-center justify-center rounded-full bg-success/20">
              <Shield className="size-5 text-success" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">Review & Confirm Enrollment</h2>
              <p className="text-sm text-muted-foreground">
                Please review your policy details before submitting
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Close dialog"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="space-y-6 px-6 py-6">
          <div className="rounded-2xl border border-success/30 bg-success/5 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-foreground">{resolvedPolicyName}</h3>
                <p className="text-sm text-muted-foreground">
                  Sum insured: <strong className="text-foreground">{resolvedCoverageAmount}</strong> ·{' '}
                  Floater · Batch 1
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-3 py-1">
                <CircleCheck className="size-3 text-success" aria-hidden="true" />
                <span className="text-xs font-semibold text-success">Active Jun 1</span>
              </span>
            </div>
          </div>

          <div>
            <h4 className="mb-3 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Premium Breakdown
            </h4>
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-muted-foreground">
                      Member
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-muted-foreground">
                      Relation
                    </th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-muted-foreground">
                      Annual
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {selfDetails?.name || 'Employee'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {selfDetails?.dob || '-'} {/* · {selfDetails?.gender || '-'} */}
                        </p>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-muted-foreground">
                        You{' '}
                        <span className="inline-block rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                          Employee (Self)
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-foreground">
                      {formatCurrency(
                        Number.isFinite(apiSelfPremium) ? apiSelfPremium : BASE_MEMBER_PREMIUM
                      )}
                    </td>
                  </tr>
                  {dependentRows.map((member) => (
                    <tr key={member.id}>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{member.name}</p>
                          <p className="text-xs text-muted-foreground">{member.meta || '-'}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-muted-foreground">
                          {getDisplayRelation(member.relation)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-semibold text-foreground">
                        +{formatCurrency(Number(member.premium || 0))}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-muted/30">
                    <td colSpan={2} className="px-4 py-3">
                      <p className="text-sm font-bold text-foreground">
                        Total Annual Premium ({totalMembers} members)
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="text-lg font-bold text-foreground">
                        {formatCurrency(totalPremium)}{' '}
                        <span className="text-xs font-normal text-muted-foreground">/yr</span>
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Final deduction follows HR band - no extra step needed.
            </p>
          </div>

          <div className="flex gap-3">
            <input
              type="checkbox"
              id="confirm-checkbox"
              checked={confirmChecked}
              onChange={(e) => setConfirmChecked(e.target.checked)}
              className="mt-1 size-4 cursor-pointer rounded border border-border"
            />
            <label htmlFor="confirm-checkbox" className="text-sm text-muted-foreground">
              I confirm that all information above is accurate and I consent to enrollment in the{' '}
              <strong className="text-foreground">{resolvedPolicyName}</strong>{' '}
              under Aziron&apos;s corporate benefits program.
            </label>
          </div>

          {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}
        </div>

        <div className="flex gap-3 border-t border-border px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 rounded-2xl border border-border bg-card px-6 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted"
          >
            Review Again
          </button>
          <button
            type="button"
            disabled={!confirmChecked || isSubmitting}
            onClick={handleConfirm}
            className={`flex-1 rounded-2xl px-6 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
              confirmChecked && !isSubmitting
                ? 'border border-primary bg-primary text-primary-foreground hover:bg-primary/90'
                : 'border border-border bg-muted text-muted-foreground/50 cursor-not-allowed'
            }`}
          >
            <span className="flex items-center justify-center gap-2">
              <CircleCheck className="size-4" aria-hidden="true" />
              {isSubmitting ? 'Submitting...' : 'Confirm & Submit'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
