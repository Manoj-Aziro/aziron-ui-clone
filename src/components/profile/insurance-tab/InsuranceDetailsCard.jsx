import {
  ArrowRight,
  Calendar,
  ChevronDown,
  CircleCheck,
  Clock,
  Eye,
  Info,
  Lock,
  Users,
} from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import {
  formatDeadlineDate,
  getDaysLeftText,
} from '@/components/profile/insurance-enrollment/EnrollmentFormSections';

function DeadlineInfo({ showDeadlineInfo, deadlineLabel, batchLabel }) {
  if (!showDeadlineInfo) {
    return null;
  }

  return (
    <div className="mt-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
      <div className="flex gap-3">
        <div className="mt-1 flex-shrink-0">
          <Info className="size-5 text-foreground/80" />
        </div>
        <div className="flex-1">
          <h4 className="font-semibold text-foreground">
            If you miss the deadline - employee-only plan applies automatically
          </h4>
          <p className="mt-2 text-sm text-foreground/80">
            After {deadlineLabel} ({batchLabel}), if you have{' '}
            <strong className="font-semibold">not completed</strong> enrollment, the system will
            automatically assign the <strong className="font-semibold">employee-only</strong>{' '}
            corporate insurance option. You will be{' '}
            <strong className="font-semibold">notified by email</strong> when this runs.
          </p>
          <ul className="mt-3 space-y-2 text-sm text-foreground/80">
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Dependents are <strong className="font-semibold">not covered</strong> under this
                automatic default.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Coverage is <strong className="font-semibold">employee-only</strong> (no spouse,
                parents, or children on the policy).
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Premium is <strong className="font-semibold">calculated automatically</strong> from
                your employer&apos;s corporate insurance configuration - not from any in-progress
                draft with dependents.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="font-semibold">-</span>
              <span>
                Your <strong className="font-semibold">enrollment / HR status</strong> is updated
                after the enrollment window expires.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function InsuranceStatCards({ deadlineLabel, dependentCount }) {
  const cards = [
    {
      title: 'Enrollment Deadline',
      value: deadlineLabel || 'TBD',
      icon: Calendar,
      iconStyle: { background: 'linear-gradient(135deg, #dc2626 0%, #f97316 100%)' },
    },
    {
      title: 'Estimated Time',
      value: '~ 5 minutes',
      icon: Clock,
      iconStyle: { background: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 100%)' },
    },
    {
      title: 'Coverage Includes',
      value: dependentCount > 0 ? 'Self + Family Dependents' : 'Self only',
      icon: Users,
      iconStyle: { background: 'linear-gradient(135deg, #059669 0%, #16a34a 100%)' },
    },
  ];

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.title} className="rounded-xl border border-border/80 bg-card shadow-sm">
            <CardContent className="flex flex-col p-4">
              <div
                className="mb-4 flex size-9 items-center justify-center rounded-xl"
                style={card.iconStyle}
              >
                <Icon className="size-4 text-white" />
              </div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-foreground/70">
                {card.title}
              </p>
              <p className="text-sm leading-5 text-foreground">{card.value}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function InsuranceComplianceFooter() {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5 sm:gap-5">
      <div className="flex items-center gap-1.5">
        <Lock className="size-3.5 shrink-0 text-foreground/70" />
        <span className="text-xs text-foreground/70">Information is securely encrypted</span>
      </div>
      <div className="flex items-center gap-1.5">
        <CircleCheck className="size-3.5 shrink-0 text-foreground/70" />
        <span className="text-xs text-foreground/70">HR &amp; Insurance compliant</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Info className="size-3.5 shrink-0 text-foreground/70" />
        <span className="text-xs text-foreground/70">Used only for enrollment purposes</span>
      </div>
    </div>
  );
}

export default function InsuranceDetailsCard({
  displayName,
  showDeadlineInfo,
  setShowDeadlineInfo,
  setPolicyOpen,
  onContinueEnrollment,
  enrollmentDeadline,
  batchName,
  policyName,
  dependentCount,
}) {
  const deadlineLabel = formatDeadlineDate(enrollmentDeadline);
  const daysLeftLabel = getDaysLeftText(enrollmentDeadline);

  const formatBatchName = (raw) => {
    if (!raw) return;
    const cleaned = String(raw).replace(/_/g, ' ').trim();
    return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const batchLabel = formatBatchName(batchName);
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card/95 shadow-lg backdrop-blur-md lg:w-2/3">
      <div className="flex flex-col px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-5 md:px-5 md:py-5 lg:px-6 lg:py-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[1.2px] text-foreground/80">
            <span className="inline-block size-1.5 rounded-full bg-emerald-500" />
            Open Enrollment - Closes {deadlineLabel}
          </span>
          <div className="h-px flex-1 bg-gradient-to-r from-primary/30 to-transparent" />
        </div>

        <h3 className="mb-3 text-lg font-semibold text-foreground sm:text-xl">
          Welcome, {displayName}
        </h3>

        <div
          className="mb-4 flex flex-col gap-2 rounded-2xl border border-border bg-background/80 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
          role="region"
          aria-label="Enrollment deadline"
        >
          <div className="flex min-w-0 items-start gap-2">
            <Calendar className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Enrollment closes <strong className="font-semibold">{deadlineLabel}</strong>
              </p>
              <p className="mt-0.5 text-xs text-foreground/70">
                Complete enrollment before the deadline (end of day, your local time)
              </p>
            </div>
          </div>
          <span className="self-start rounded-full border border-border bg-card px-2.5 py-1 text-xs font-bold tabular-nums text-foreground sm:self-center">
            {daysLeftLabel}
          </span>
        </div>

        <p className="mb-3 text-sm leading-relaxed text-foreground/80 sm:text-base sm:leading-6">
          Aziro has partnered with{' '}
          <strong className="font-bold text-foreground">{policyName}</strong> to provide
          comprehensive corporate health insurance coverage for you and your eligible dependents.
          Review the policy and complete enrollment in about 5 minutes.
        </p>

        <p className="mb-4 text-sm leading-relaxed text-foreground/80">
          To add <strong className="font-semibold text-foreground">family members</strong> (spouse,
          parents, children) to your policy, submit before the window closes. If you miss the
          deadline, the company automatically assigns you{' '}
          <strong className="font-semibold text-foreground">individual-only coverage</strong> at no
          extra cost.
        </p>

        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowDeadlineInfo(!showDeadlineInfo)}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-background px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted/70"
          >
            <span>What if I miss the deadline?</span>
            <ChevronDown
              className={`size-4 shrink-0 text-foreground/70 transition-transform ${
                showDeadlineInfo ? 'rotate-180' : ''
              }`}
            />
          </button>
          <DeadlineInfo
            showDeadlineInfo={showDeadlineInfo}
            deadlineLabel={deadlineLabel}
            batchLabel={batchLabel}
          />
        </div>

        <InsuranceStatCards deadlineLabel={deadlineLabel} dependentCount={dependentCount} />

        <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-[280px_minmax(220px,1fr)] md:items-center">
          <button
            type="button"
            onClick={onContinueEnrollment}
            className="inline-flex h-[50px] w-full items-center justify-center gap-1.5 rounded-2xl bg-primary px-6 py-2 text-base font-medium text-primary-foreground shadow-md transition-colors hover:bg-primary/90"
          >
            Continue Enrollment
            <ArrowRight className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setPolicyOpen(true)}
            aria-label="Open policy details panel"
            className="inline-flex h-[50px] w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-background px-6 py-2 text-base font-medium text-foreground transition-colors hover:bg-muted"
          >
            View Policy Details
            <Eye className="size-3.5" />
          </button>
        </div>

        <InsuranceComplianceFooter />
      </div>
    </div>
  );
}
