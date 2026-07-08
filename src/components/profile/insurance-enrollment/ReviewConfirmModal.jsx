import { useState } from 'react';
import { createPortal } from 'react-dom';

import { CircleCheck, Shield, X } from 'lucide-react';
import PropTypes from 'prop-types';

import { formatCurrency } from './constants';
import { getDisplayRelation, formatDobDisplay } from './EnrollmentFormSections';

const formatPolicyDate = (value) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
};

export default function ReviewConfirmModal({
  isOpen,
  onClose,
  familyMembers,
  selectedCoverageAmount,
  policyName,
  policyStartDate,
  policyEndDate,
  selfDetails,
  isSubmitting = false,
  submitError = '',
  onConfirm,
}) {
  const [confirmChecked, setConfirmChecked] = useState(false);

  if (!isOpen) return null;

  const apiSelfPremium = Number(selfDetails?.premium);

  const dependentRows = familyMembers.map((member) => ({
    id: member.id,
    name: member.name || '-',
    meta: formatDobDisplay(member.dob),
    relation: member.relation || '-',
    age: member.age,
    premium: Number.isFinite(member?.premium) ? member.premium : 0,
  }));

  const totalMembers = dependentRows.length + 1;
  const calculatedTotalPremium =
    (Number.isFinite(apiSelfPremium) ? apiSelfPremium : 0) +
    dependentRows.reduce((sum, member) => sum + Number(member.premium || 0), 0);
  const totalPremium = calculatedTotalPremium;
  const resolvedPolicyName = policyName || '-';
  const resolvedCoverageAmount = Number.isFinite(Number(selectedCoverageAmount))
    ? formatCurrency(Number(selectedCoverageAmount))
    : '-';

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

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[600px] flex-col rounded-3xl bg-card shadow-2xl">
        <div className="flex shrink-0 items-start justify-between border-b border-border px-6 py-4">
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

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <div className="rounded-2xl border border-success/30 bg-success/5 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-foreground">{resolvedPolicyName}</h3>
                {policyStartDate && policyEndDate ? (
                  <p className="text-sm text-muted-foreground">
                    Policy tenure:{' '}
                    <strong className="text-foreground">
                      {formatPolicyDate(policyStartDate)} - {formatPolicyDate(policyEndDate)}
                    </strong>
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  Sum insured: <strong className="text-foreground">{resolvedCoverageAmount}</strong>
                </p>
              </div>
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
                    <th className="px-4 py-2 text-left text-xs font-semibold text-muted-foreground">
                      Age
                    </th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-muted-foreground">
                      Premium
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
                          {formatDobDisplay(selfDetails?.dob)}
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
                    <td className="px-4 py-3 text-sm font-semibold text-foreground">
                      {Number.isFinite(selfDetails?.age) ? `${selfDetails.age} years` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-foreground">
                      {formatCurrency(Number.isFinite(apiSelfPremium) ? apiSelfPremium : 0)}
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
                      <td className="px-4 py-3 text-sm font-semibold text-foreground">
                        {Number.isFinite(member?.age) ? `${member.age} years` : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-semibold text-foreground">
                        {formatCurrency(Number(member.premium || 0))}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-muted/30">
                    <td colSpan={3} className="px-4 py-3">
                      <p className="text-sm font-bold text-foreground">
                        Total Premium ({totalMembers} members)
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p className="text-lg font-bold text-foreground">
                        {formatCurrency(totalPremium)}
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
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
              <strong className="text-foreground">{resolvedPolicyName}</strong> under Aziron&apos;s
              corporate benefits program.
            </label>
          </div>

          {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}
        </div>

        <div className="flex shrink-0 gap-3 border-t border-border px-6 py-4">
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
    </div>,
    document.body
  );
}

const memberShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  dob: PropTypes.string,
  relation: PropTypes.string,
  age: PropTypes.number,
  premium: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
});

ReviewConfirmModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  familyMembers: PropTypes.arrayOf(memberShape).isRequired,
  selectedCoverageAmount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  policyName: PropTypes.string,
  policyStartDate: PropTypes.string,
  policyEndDate: PropTypes.string,
  selfDetails: PropTypes.shape({
    name: PropTypes.string,
    dob: PropTypes.string,
    age: PropTypes.number,
    premium: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }).isRequired,
  isSubmitting: PropTypes.bool,
  submitError: PropTypes.string,
  onConfirm: PropTypes.func.isRequired,
};
