import { useEffect, useState } from 'react';

import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  FileText,
  IndianRupee,
  Info,
  PanelRightOpen,
  Plus,
  Shield,
  Sparkles,
  Stethoscope,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';

import { useClipboard } from '@/hooks/use-clipboard';

const WORK_PROFILE = ['EMP-2024-000', 'Admin', 'admin@aziro.com', 'Operations', '2022-03-14'];

const SELF_FIELDS = [
  { label: 'Date of Birth', value: 'Apr 12, 1985' },
  { label: 'Age', value: '41 years' },
  { label: 'Gender', value: 'Female' },
];

const FAMILY_MEMBER_OPTIONS = ['Father', 'Mother', 'Spouse', 'Child'];
const RELATION_GENDER_MAP = {
  Father: 'Male',
  Mother: 'Female',
  Spouse: 'Male',
  Child: 'Not specified',
};

const COVERAGE_AMOUNTS = [
  '1 Lakh (Rs 1,00,000)',
  '2 Lakhs (Rs 2,00,000)',
  '3 Lakhs (Rs 3,00,000)',
  '4 Lakhs (Rs 4,00,000)',
  '5 Lakhs (Rs 5,00,000)',
  '7 Lakhs (Rs 7,00,000)',
  '8 Lakhs (Rs 8,00,000)',
  '10 Lakhs (Rs 10,00,000)',
];

const SELF_SUMMARY_ROWS = [
  ['Name (Gov. ID)', 'Alexandra R. Admin'],
  ['DOB', 'Apr 12, 1985'],
  ['Age', '41'],
  ['Mobile', '+1 (555) 010-0001'],
  ['Gender', 'Female'],
];

const COVERAGE_SUMMARY_ROWS = [
  ['Sum insured', 'Rs 4,00,000'],
  ['Annual premium (est.)', 'Rs 1,206'],
];

const POLICY_NAME = 'HealthFirst Plus Group Mediclaim Policy 2026';
const POLICY_PROVIDER = 'HealthFirst Plus Group Mediclaim Policy';
const POLICY_SHORT_NAME = 'HealthFirst Plus Mediclaim';
const POLICY_PLAN = 'Family floater';
const POLICY_VALIDITY = 'Activates after approval';
const SELF_MEMBER = {
  id: 'self-member',
  name: 'Alexandra R. Admin',
  dob: 'Apr 12, 1985',
  gender: 'Female',
  relation: 'Employee (Self)',
};
const BASE_MEMBER_PREMIUM = 860;
const DEPENDENT_PREMIUM = 138;

function getCoverageAmount(selectedCoverage) {
  const option = COVERAGE_AMOUNTS[Number(selectedCoverage) - 1];
  const matchedAmount = option?.match(/Rs ([\d,]+)/);

  return matchedAmount ? `₹${matchedAmount[1]}` : '₹3,00,000';
}

function getAnnualPremium(memberCount) {
  return BASE_MEMBER_PREMIUM + Math.max(memberCount - 1, 0) * DEPENDENT_PREMIUM;
}

function formatCurrency(amount) {
  return `₹${new Intl.NumberFormat('en-IN').format(amount)}`;
}

function formatSubmissionDate(date) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function getInitials(name) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function createReferenceId(date) {
  return `INS-${date.getFullYear()}-${String(date.getTime()).slice(-5)}`;
}

function SectionStatus() {
  return (
    <span className="rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
      Complete
    </span>
  );
}

function SummaryRows({ rows }) {
  return rows.map(([label, value]) => (
    <div
      key={label}
      className="flex items-start justify-between gap-2 border-b border-border/60 py-1.5 last:border-0"
    >
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="text-right text-xs font-medium leading-snug text-foreground">{value}</span>
    </div>
  ));
}

function EnrollmentHeader() {
  return (
    <header>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Insurance Enrollment</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Fill in your details below - changes save automatically to{' '}
            <strong className="font-medium text-muted-foreground">
              this browser on this device
            </strong>
            .
          </p>
        </div>
        <div
          className="inline-flex flex-col items-end gap-0.5 rounded-xl border border-success/30 bg-success/10 px-3 py-2"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          title="Draft is stored in this browser only. Clearing site data will remove it."
        >
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-success">
            <span className="size-1.5 rounded-full bg-success/100" />
            All changes saved
          </span>
          <span className="max-w-[200px] text-right text-[10px] font-medium leading-tight text-success opacity-90">
            On this device - saved just now (12:00 PM)
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Work Profile
        </span>
        {WORK_PROFILE.map((item, index) => (
          <span key={item} className="flex items-center gap-2">
            <span className="text-xs text-border" aria-hidden="true">
              {index === 0 ? '' : '·'}
            </span>
            <span
              className={`text-xs ${index === 1 ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}
            >
              {item}
            </span>
          </span>
        ))}
      </div>
    </header>
  );
}

function EnrollmentDeadline() {
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      role="region"
      aria-label="Enrollment deadline"
    >
      <div className="min-w-0 flex items-start gap-2">
        <Calendar className="mt-0.5 size-[13px] shrink-0 text-warning" aria-hidden="true" />
        <div>
          <p className="text-xs font-medium text-foreground">
            Enrollment closes <strong className="font-semibold">Jun 15, 2026</strong>
            <span className="font-normal text-muted-foreground"> - Batch 1</span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Window: May 1 - May 15 (end of day, your local time)
          </p>
        </div>
      </div>
      <span className="self-start rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold tabular-nums text-foreground sm:self-center">
        25 days left
      </span>
    </div>
  );
}

function DeadlineAlert() {
  return (
    <details className="group rounded-2xl border border-warning/30 bg-warning/5">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-2.5 select-none">
        <TriangleAlert className="size-[13px] shrink-0 text-warning" aria-hidden="true" />
        <span className="flex-1 text-xs font-medium text-foreground">
          If you miss the deadline - individual-only coverage applies automatically
        </span>
        <ChevronDown
          className="size-[13px] shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="space-y-1 border-t border-warning/30 px-4 pb-3 pt-0 text-xs leading-relaxed text-muted-foreground">
        <p className="mt-2">
          After <strong className="text-foreground">May 15, 2026</strong>, if you haven&apos;t
          submitted, the company assigns you individual-only coverage and notifies you by email.
        </p>
        <ul className="mt-1.5 ml-3 list-outside list-disc space-y-0.5">
          <li>
            Family members are <strong className="text-foreground">not included</strong> in the
            automatic plan
          </li>
          <li>
            Your cost is <strong className="text-foreground">Rs 0</strong> - the company pays for
            individual coverage
          </li>
          <li>You can update your coverage during the next enrollment batch</li>
        </ul>
      </div>
    </details>
  );
}

function SelfInsuranceSection() {
  return (
    <section
      id="enroll-section-self"
      className="scroll-mt-28 overflow-hidden rounded-2xl border border-success/30 bg-card transition-all duration-200"
      aria-labelledby="enroll-heading-self"
    >
      <button
        type="button"
        className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        <div className="flex items-center gap-3">
          <div className="flex size-6 flex-shrink-0 items-center justify-center rounded-full bg-success/100">
            <CircleCheck className="size-[13px] text-white" aria-hidden="true" />
          </div>
          <div>
            <h2 id="enroll-heading-self" className="text-sm font-semibold text-foreground">
              Self Insurance Details
            </h2>
            <p className="text-xs text-muted-foreground">
              Personal health information for your policy
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SectionStatus />
          <ChevronDown className="size-[15px] rotate-180 text-muted-foreground transition-transform" />
        </div>
      </button>

      <div className="border-t border-border px-6 pb-6">
        <div className="pt-5">
          <dl className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
              <div className="min-w-0 flex-1">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Name (as per Government ID)
                </dt>
                <dd className="mt-1.5 break-words text-sm font-medium text-foreground">
                  Alexandra R. Admin
                </dd>
              </div>

              <div className="w-full shrink-0 sm:w-auto sm:max-w-[min(100%,20rem)] sm:text-right">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-right">
                  Mobile number
                </dt>
                <dd className="mt-2 sm:flex sm:flex-col sm:items-end">
                  <button
                    type="button"
                    aria-label="Edit mobile number"
                    title="Click to edit"
                    className="max-w-full min-w-0 rounded-md px-1 py-0.5 text-right text-sm font-medium text-foreground underline-offset-2 transition-colors hover:bg-muted/60 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:text-right"
                  >
                    +1 (555) 010-0001
                  </button>
                </dd>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-x-8 sm:gap-y-4">
              {SELF_FIELDS.map((field) => (
                <div key={field.label} className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {field.label}
                  </dt>
                  <dd className="mt-1.5 break-words text-sm font-medium text-foreground">
                    {field.value}
                  </dd>
                </div>
              ))}
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

function FamilySection({ onFamilyMembersChange }) {
  const [showFamilyMenu, setShowFamilyMenu] = useState(false);
  const [selectedRelation, setSelectedRelation] = useState('');
  const [familyMembers, setFamilyMembers] = useState([]);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [familyDraft, setFamilyDraft] = useState({
    fullName: '',
    dob: '',
    age: '',
    gender: '',
  });

  useEffect(() => {
    onFamilyMembersChange(familyMembers);
  }, [familyMembers, onFamilyMembersChange]);

  const getAgeFromDob = (dobValue) => {
    if (!dobValue) {
      return '';
    }

    const dobDate = new Date(dobValue);
    if (Number.isNaN(dobDate.getTime())) {
      return '';
    }

    const today = new Date();
    let years = today.getFullYear() - dobDate.getFullYear();
    const monthDiff = today.getMonth() - dobDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dobDate.getDate())) {
      years -= 1;
    }

    return years >= 0 ? `${years} years` : '';
  };

  const isDraftValid = familyDraft.fullName.trim() && familyDraft.dob;

  const handleSelectRelation = (relation) => {
    setShowFamilyMenu(false);
    setValidationAttempted(false);
    setSelectedRelation(relation);
    setFamilyDraft({
      fullName: '',
      dob: '',
      age: '',
      gender: RELATION_GENDER_MAP[relation] ?? 'Not specified',
    });
  };

  const handleDiscard = () => {
    setValidationAttempted(false);
    setSelectedRelation('');
    setFamilyDraft({
      fullName: '',
      dob: '',
      age: '',
      gender: '',
    });
  };

  const handleSaveFamilyMember = () => {
    setValidationAttempted(true);
    if (!isDraftValid) {
      return;
    }

    setFamilyMembers((prev) => [
      ...prev,
      {
        id: `${selectedRelation}-${Date.now()}`,
        relation: selectedRelation,
        name: familyDraft.fullName.trim(),
        dob: familyDraft.dob,
        age: familyDraft.age,
        gender: familyDraft.gender,
      },
    ]);

    handleDiscard();
  };

  return (
    <div id="enroll-section-family" className="scroll-mt-28 space-y-4">
      {familyMembers.map((member) => (
        <section key={member.id} className="rounded-2xl border border-success/30 bg-card p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">{member.relation}</h3>
            <SectionStatus />
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Name
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{member.name}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Date of Birth
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{member.dob}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Age
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{member.age || '-'}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Gender
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">{member.gender}</dd>
            </div>
          </dl>
        </section>
      ))}

      {selectedRelation ? (
        <section className="scroll-mt-28 rounded-2xl border border-primary/40 border-dashed bg-card px-6 py-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-2 font-semibold text-foreground">Add {selectedRelation}</h3>
            <button
              type="button"
              onClick={handleDiscard}
              className="text-sm font-semibold text-destructive transition-colors hover:text-destructive/80"
            >
              Discard
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Name <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={familyDraft.fullName}
                onChange={(event) =>
                  setFamilyDraft((prev) => ({
                    ...prev,
                    fullName: event.target.value,
                  }))
                }
                placeholder="Full name"
                className={`h-12 w-full rounded-xl border bg-background px-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/10 ${
                  validationAttempted && !familyDraft.fullName.trim()
                    ? 'border-destructive/70'
                    : 'border-border'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Gender
              </label>
              <div className="flex h-12 w-full items-center gap-2 rounded-xl border border-border bg-muted/50 px-4 text-sm text-foreground">
                <span>{familyDraft.gender || 'Not specified'}</span>
                <span className="text-muted-foreground">(from relationship)</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Date of Birth <span className="text-destructive">*</span>
              </label>
              <input
                type="date"
                value={familyDraft.dob}
                onChange={(event) => {
                  const dob = event.target.value;
                  setFamilyDraft((prev) => ({
                    ...prev,
                    dob,
                    age: getAgeFromDob(dob),
                  }));
                }}
                className={`h-12 w-full rounded-xl border bg-background px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/10 ${
                  validationAttempted && !familyDraft.dob
                    ? 'border-destructive/70'
                    : 'border-border'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Age (auto-calculated)
              </label>
              <input
                type="text"
                readOnly
                value={familyDraft.age || '-'}
                className="h-12 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm text-muted-foreground outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveFamilyMember}
            disabled={!isDraftValid}
            className="mt-5 inline-flex h-12 min-w-[220px] items-center justify-center rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save family member
          </button>
        </section>
      ) : null}

      <div className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={showFamilyMenu}
          onClick={() => setShowFamilyMenu((prev) => !prev)}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-card py-3.5 text-sm font-semibold text-primary transition-all hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="size-[18px]" aria-hidden="true" />
          Add Family Member
          <ChevronDown
            className={`size-4 text-muted-foreground transition-transform ${
              showFamilyMenu ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showFamilyMenu ? (
          <div
            role="menu"
            aria-label="Select family member type"
            className="absolute left-0 right-0 z-20 mt-2 rounded-xl border border-border bg-card p-1.5 shadow-lg"
          >
            {FAMILY_MEMBER_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                role="menuitem"
                onClick={() => handleSelectRelation(option)}
                className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                {option}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CoverageSection({ selectedCoverage, onCoverageChange }) {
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
            HealthFirst Plus Group Mediclaim Policy
          </strong>{' '}
          (2026). The same limit covers{' '}
          <strong className="font-medium text-muted-foreground">you and every dependent</strong> you
          save in this enrollment.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Coverage amount<span className="ml-0.5 text-destructive">*</span>
        </label>
        <select
          value={selectedCoverage}
          onChange={(event) => onCoverageChange(event.target.value)}
          className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors hover:border-border focus:border-primary focus:ring-2 focus:ring-primary/10"
        >
          <option value="">Select amount</option>
          {COVERAGE_AMOUNTS.map((item, index) => (
            <option key={item} value={String(index + 1)}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Tip: <strong className="font-semibold text-foreground">Floater policy</strong> - one shared
        sum insured that covers you and all enrolled family members together.
      </p>

      <div className="mt-4 rounded-xl border border-border bg-muted/40 px-4 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Applicable annual premium (estimate)
        </p>
        <p className="mt-1 text-xl font-bold tabular-nums text-foreground">Rs 1,206</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Based on <strong className="text-foreground">1</strong> saved dependent on this
          enrollment. Final payroll deduction follows HR rules. Corporate band (Essential / Plus /
          Premier) is derived from this amount for payroll - no extra step.
        </p>
      </div>
    </section>
  );
}

function ConsentAndActions({ hasFamilyMember, hasCoverage, onSubmit }) {
  const isSubmitEnabled = hasFamilyMember && hasCoverage;
  const completedSteps = (hasFamilyMember ? 1 : 0) + (hasCoverage ? 1 : 0) + 1;

  return (
    <>
      <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/10 p-3.5">
        <Info className="mt-0.5 size-[13px] shrink-0 text-primary" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-foreground">
          By submitting, I confirm all information is accurate and consent to enrollment in the{' '}
          <strong>HealthFirst Plus Group Mediclaim Policy 2026</strong> under Aziron&apos;s
          corporate benefits program.
        </p>
      </div>

      <div className="space-y-3 pb-4">
        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="flex gap-2">
              <div
                className={`h-3 w-3 rounded-full transition-colors ${
                  completedSteps >= 1 ? 'bg-success/80' : 'bg-muted/40'
                }`}
              />
              <div
                className={`h-3 w-3 rounded-full transition-colors ${
                  completedSteps >= 2 ? 'bg-success/80' : 'bg-muted/40'
                }`}
              />
              <div
                className={`h-3 w-3 rounded-full transition-colors ${
                  completedSteps >= 3 ? 'bg-success/80' : 'bg-amber-500/80'
                }`}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {completedSteps} of 3 sections complete
            </span>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              className="h-12 rounded-2xl border border-border bg-card px-7 text-sm font-semibold text-muted-foreground transition-colors hover:border-border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              Save as Draft
            </button>
            <button
              type="button"
              onClick={onSubmit}
              disabled={!isSubmitEnabled}
              aria-label="Submit enrollment"
              className={`flex h-12 items-center gap-2 rounded-2xl border px-7 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                isSubmitEnabled
                  ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer'
                  : 'border-border bg-muted text-muted-foreground/80 opacity-50 cursor-not-allowed'
              }`}
            >
              <CircleCheck className="size-[15px]" aria-hidden="true" />
              Submit Enrollment
            </button>
          </div>
        </div>

        <p className="text-center text-[14px] text-muted-foreground">
          Complete coverage selection, Self Insurance, and family dependents (save or discard
          drafts) to continue.
        </p>
      </div>
    </>
  );
}

function StickySummary({ familyMembers }) {
  const hasSavedMembers = familyMembers.length > 0;

  return (
    <aside className="hidden lg:sticky lg:top-4 lg:block lg:min-h-0 lg:max-h-[calc(100vh-1.25rem)] lg:self-start lg:overflow-y-auto lg:pr-1 [scrollbar-gutter:stable]">
      <div className="flex flex-col gap-3 rounded-2xl border border-border/90 bg-gradient-to-b from-card to-muted/50 p-4 shadow-xl shadow-border/25">
        <div className="rounded-xl border border-primary/15 bg-primary/5 px-3 py-2">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-foreground">
            <Sparkles className="size-[13px] shrink-0 text-primary" aria-hidden="true" />
            HealthFirst Plus Group Mediclaim Policy (2026)
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-muted/30 transition-all duration-200">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                <Stethoscope className="size-[15px]" aria-hidden="true" />
              </div>
              <span className="truncate text-xs font-bold uppercase tracking-wide text-foreground/80">
                Self insurance
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <CircleCheck className="size-[14px] text-success" aria-hidden="true" />
              <ChevronDown
                className="size-[14px] rotate-180 text-muted-foreground transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>
          <div className="border-t border-border/60 px-3 pb-3 pt-1">
            <SummaryRows rows={SELF_SUMMARY_ROWS} />
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-muted/30 transition-all duration-200">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                <Users className="size-[15px]" aria-hidden="true" />
              </div>
              <span className="truncate text-xs font-bold uppercase tracking-wide text-foreground/80">
                Family
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!hasSavedMembers ? (
                <TriangleAlert className="size-[14px] text-warning" aria-hidden="true" />
              ) : (
                <CircleCheck className="size-[14px] text-success" aria-hidden="true" />
              )}
              <ChevronDown
                className="size-[14px] rotate-180 text-muted-foreground transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>

          <div className="border-t border-border/60 px-3 pb-3 pt-1">
            {hasSavedMembers
              ? familyMembers.map((member) => (
                  <div
                    key={member.id}
                    className="mb-2 rounded-lg border border-border/80 bg-card/80 px-2 py-2 last:mb-0"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">
                        {member.relation}
                      </p>
                      <span className="rounded-full border border-success/30 bg-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-success">
                        Complete
                      </span>
                    </div>
                    <SummaryRows
                      rows={[
                        ['Name', member.name],
                        ['DOB', member.dob || '-'],
                        ['Age', member.age || '-'],
                        ['Gender', member.gender || '-'],
                      ]}
                    />
                  </div>
                ))
              : null}
          </div>
        </div>

        <div className="rounded-xl border border-primary/25 bg-primary/5 shadow-sm transition-all duration-200">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                <Shield className="size-[15px]" aria-hidden="true" />
              </div>
              <span className="truncate text-xs font-bold uppercase tracking-wide text-foreground/80">
                Coverage
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <CircleCheck className="size-[14px] text-success" aria-hidden="true" />
              <ChevronDown
                className="size-[14px] rotate-180 text-muted-foreground transition-transform"
                aria-hidden="true"
              />
            </div>
          </button>
          <div className="border-t border-border/60 px-3 pb-3 pt-1">
            <SummaryRows rows={COVERAGE_SUMMARY_ROWS} />
          </div>
        </div>

        <div
          className="rounded-xl border border-primary/20 px-4 py-3"
          style={{
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--primary) 6%, var(--card)) 0%, color-mix(in srgb, var(--primary) 12%, var(--card)) 100%)',
          }}
        >
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-primary/70">
            Estimated premium
          </p>
          <div className="flex items-end justify-between gap-2">
            <div className="flex items-baseline gap-0.5">
              <IndianRupee className="mb-0.5 size-[18px] text-primary" strokeWidth={2.5} />
              <span className="text-2xl font-bold leading-none tabular-nums text-primary">
                1,206
              </span>
            </div>
            <span className="mb-0.5 text-[11px] font-medium text-primary/60">/ year</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-primary/10 pt-1.5">
            <span className="text-[10px] text-primary/60">Monthly equivalent</span>
            <span className="text-[11px] font-semibold tabular-nums text-primary/80">
              Rs 101 / mo
            </span>
          </div>
          <p className="mt-1 text-[10px] text-primary/50">Floater - 2 members</p>
        </div>
      </div>
    </aside>
  );
}

function MobileSummaryButton() {
  return (
    <button
      type="button"
      className="fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border/30 bg-foreground px-5 py-3 text-sm font-semibold text-background shadow-lg shadow-foreground/25 transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:hidden"
      style={{ bottom: '16.3334px' }}
    >
      <PanelRightOpen className="size-4" aria-hidden="true" />
      View live summary
    </button>
  );
}

function ReviewConfirmModal({ isOpen, onClose, familyMembers, selectedCoverage, onConfirm }) {
  const [confirmChecked, setConfirmChecked] = useState(false);

  if (!isOpen) return null;

  const totalMembers = familyMembers.length + 1;
  const totalPremium = getAnnualPremium(totalMembers);
  const coverageAmount = getCoverageAmount(selectedCoverage);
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
        {/* Header */}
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

        {/* Content */}
        <div className="space-y-6 px-6 py-6">
          {/* Policy Info */}
          <div className="rounded-2xl border border-success/30 bg-success/5 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-foreground">{POLICY_NAME}</h3>
                <p className="text-sm text-muted-foreground">
                  Sum insured: <strong className="text-foreground">{coverageAmount}</strong> ·{' '}
                  Floater · Batch 1
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-3 py-1">
                <CircleCheck className="size-3 text-success" aria-hidden="true" />
                <span className="text-xs font-semibold text-success">Active Jun 1</span>
              </span>
            </div>
          </div>

          {/* Premium Breakdown */}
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
                        <p className="text-sm font-semibold text-foreground">Alexandra R. Admin</p>
                        <p className="text-xs text-muted-foreground">Apr 12, 1985 · Female</p>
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
                      {formatCurrency(BASE_MEMBER_PREMIUM)}
                    </td>
                  </tr>
                  {familyMembers.map((member) => (
                    <tr key={member.id}>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{member.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {member.dob || '-'} · {member.gender || '-'}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-muted-foreground">{member.relation}</span>
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-semibold text-foreground">
                        +{formatCurrency(DEPENDENT_PREMIUM)}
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
              Final deduction follows HR band — no extra step needed.
            </p>
          </div>

          {/* Confirmation Checkbox */}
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
              <strong className="text-foreground">
                HealthFirst Plus Group Mediclaim Policy 2026
              </strong>{' '}
              under Aziron&apos;s corporate benefits program.
            </label>
          </div>
        </div>

        {/* Footer */}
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
            disabled={!confirmChecked}
            onClick={handleConfirm}
            className={`flex-1 rounded-2xl px-6 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
              confirmChecked
                ? 'border border-primary bg-primary text-primary-foreground hover:bg-primary/90'
                : 'border border-border bg-muted text-muted-foreground/50 cursor-not-allowed'
            }`}
          >
            <span className="flex items-center justify-center gap-2">
              <CircleCheck className="size-4" aria-hidden="true" />
              Confirm & Submit
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

function OverviewTile({ label, value, action }) {
  return (
    <div className="rounded-xl border border-border/80 bg-card text-card-foreground shadow-sm transition-shadow hover:shadow-md">
      <div className="p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div className="mt-1.5 flex items-center gap-1.5">
          <p className="min-w-0 text-sm font-semibold leading-snug text-foreground">{value}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

function MemberCoverageCard({ member }) {
  return (
    <button
      type="button"
      aria-expanded="false"
      className="rounded-xl border border-border/80 bg-card p-4 text-left shadow-sm transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/5 text-sm font-semibold text-primary ring-2 ring-background">
          {getInitials(member.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{member.name}</p>
          <p className="text-xs text-muted-foreground">{member.relation}</p>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
            <CircleCheck className="size-3" aria-hidden="true" />
            Covered
          </span>
        </div>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform"
          aria-hidden="true"
        />
      </div>
    </button>
  );
}

function SubmittedEnrollmentView({ submission }) {
  const { copyToClipboard, isCopied } = useClipboard();

  return (
    <div className="flex min-h-0 flex-1 basis-0 flex-col overflow-y-auto overscroll-y-contain">
      <div className="flex min-h-0 w-full flex-1 flex-col" style={{ opacity: 1 }}>
        <div className="flex min-h-0 w-full flex-1 flex-col">
          <div className="relative flex min-h-0 w-full flex-1 flex-col bg-[linear-gradient(180deg,color-mix(in_srgb,var(--muted)_70%,var(--background))_0%,var(--background)_32%)]">
            <div className="mx-auto w-full max-w-5xl px-4 py-5 pb-28 sm:px-6 sm:py-6">
              <div className="space-y-8 pb-6">
                <div className="-mx-1 px-1 pb-2">
                  <div
                    className="relative overflow-hidden rounded-2xl border border-border/60 bg-card shadow-lg"
                    style={{
                      background:
                        'linear-gradient(135deg, color-mix(in srgb, var(--card) 92%, var(--primary) 8%) 0%, var(--card) 45%, color-mix(in srgb, var(--card) 95%, var(--success) 5%) 100%)',
                    }}
                  >
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_100%_0%,color-mix(in_srgb,var(--primary)_12%,transparent),transparent)]" />
                    <div className="relative p-5 sm:p-6">
                      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-4xl border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-primary">
                                Submitted
                              </span>
                            </div>
                          </div>
                          <p className="mt-3 text-sm text-muted-foreground">
                            Thanks Admin, we&apos;ve received your enrollment.
                          </p>

                          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">
                                Annual premium
                              </p>
                              <p className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                                {submission.premium}/yr
                              </p>
                            </div>
                            <div>
                              <p className="text-xs font-medium text-muted-foreground">
                                Sum insured
                              </p>
                              <p className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                                {submission.coverageAmount}
                              </p>
                            </div>
                            <div className="pb-1">
                              <p className="text-xs font-medium text-muted-foreground">Plan</p>
                              <p className="text-sm font-semibold text-foreground">
                                {submission.plan}
                              </p>
                            </div>
                          </div>

                          <div className="mt-5 grid gap-3 sm:grid-cols-3">
                            <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                              <p className="text-[11px] text-muted-foreground">Provider</p>
                              <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-foreground">
                                {submission.provider}
                              </p>
                            </div>
                            <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                              <p className="text-[11px] text-muted-foreground">Validity</p>
                              <p className="mt-0.5 text-xs font-semibold text-foreground">
                                {submission.validity}
                              </p>
                            </div>
                            <div className="rounded-lg bg-background/60 px-3 py-2.5 ring-1 ring-border/50">
                              <p className="text-[11px] text-muted-foreground">Members covered</p>
                              <p className="mt-0.5 text-xs font-semibold text-foreground">
                                {submission.members.length} insured
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <p className="mt-4 text-xs text-muted-foreground">
                        Reference{' '}
                        <span className="font-mono font-semibold text-foreground">
                          {submission.referenceId}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <section>
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                        Policy overview
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        Key identifiers and plan details at a glance.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <OverviewTile
                      label="Reference ID"
                      value={submission.referenceId}
                      action={
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(submission.referenceId, {
                              successMessage: 'Reference ID copied',
                            })
                          }
                          className="shrink-0 text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none"
                          aria-label="Copy policy reference ID"
                        >
                          {isCopied ? (
                            <Check className="size-[14px]" />
                          ) : (
                            <FileText className="size-[14px]" />
                          )}
                        </button>
                      }
                    />
                    <OverviewTile label="Plan" value={POLICY_SHORT_NAME} />
                    <OverviewTile label="Sum insured" value={submission.coverageAmount} />
                    <OverviewTile label="Coverage type" value={submission.plan} />
                    <OverviewTile label="Annual premium" value={`${submission.premium}/yr`} />
                    <OverviewTile label="Submitted" value={submission.submittedOn} />
                  </div>
                </section>

                <section>
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                        Insured members
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        Everyone covered under this policy.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {submission.members.map((member) => (
                      <MemberCoverageCard key={member.id} member={member} />
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function InsuranceEnrollment() {
  const [familyMembersSummary, setFamilyMembersSummary] = useState([]);
  const [selectedCoverage, setSelectedCoverage] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [submittedEnrollment, setSubmittedEnrollment] = useState(null);

  const hasFamilyMember = familyMembersSummary.length > 0;
  const hasCoverage = selectedCoverage !== '';

  const handleConfirmSubmit = () => {
    const submittedAt = new Date();
    const enrolledMembers = [
      SELF_MEMBER,
      ...familyMembersSummary.map((member) => ({
        ...member,
        relation: member.relation,
      })),
    ];

    setSubmittedEnrollment({
      referenceId: createReferenceId(submittedAt),
      submittedOn: formatSubmissionDate(submittedAt),
      premium: formatCurrency(getAnnualPremium(enrolledMembers.length)),
      coverageAmount: getCoverageAmount(selectedCoverage),
      members: enrolledMembers,
      provider: POLICY_PROVIDER,
      validity: POLICY_VALIDITY,
      plan: POLICY_PLAN,
    });
    setShowReviewModal(false);
  };

  if (submittedEnrollment) {
    return <SubmittedEnrollmentView submission={submittedEnrollment} />;
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 basis-0 flex-col overflow-y-auto overscroll-y-contain">
        <div className="flex min-h-0 w-full flex-1 flex-col" style={{ opacity: 1 }}>
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="mx-auto max-w-[1320px] space-y-4 px-3 pb-24 pt-4 sm:px-4 sm:pb-20 sm:pt-6 md:px-6">
              <EnrollmentHeader />
              <EnrollmentDeadline />
              <DeadlineAlert />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_min(32%,380px)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-10">
                <div className="min-w-0 space-y-4">
                  <SelfInsuranceSection />
                  <FamilySection onFamilyMembersChange={setFamilyMembersSummary} />
                  <CoverageSection
                    selectedCoverage={selectedCoverage}
                    onCoverageChange={setSelectedCoverage}
                  />
                  <ConsentAndActions
                    hasFamilyMember={hasFamilyMember}
                    hasCoverage={hasCoverage}
                    onSubmit={() => setShowReviewModal(true)}
                  />
                </div>
                <StickySummary familyMembers={familyMembersSummary} />
              </div>

              <MobileSummaryButton />
            </div>
          </div>
        </div>
      </div>

      <ReviewConfirmModal
        isOpen={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        familyMembers={familyMembersSummary}
        selectedCoverage={selectedCoverage}
        onConfirm={handleConfirmSubmit}
      />
    </>
  );
}
