import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import {
  Calendar,
  ChevronDown,
  CircleCheck,
  IndianRupee,
  Info,
  PanelRightOpen,
  Pencil,
  Plus,
  Shield,
  Stethoscope,
  Trash2,
  Loader,
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

import {
  FAMILY_MEMBER_TYPES,
  MAX_FAMILY_MEMBERS,
  MAX_CHILDREN,
  SELF_SUMMARY_ROWS,
} from './constants';
import { SummaryRows } from './common';
import { calculatePremiumFromApi } from '@/services/insuranceGmiService';
import { formatCreatedDate } from '@/utils/agent-util.js';

const PREMIUM_CALC_DEBOUNCE_MS = 300;

const userDataPropType = PropTypes.shape({
  employee_number: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  designation: PropTypes.string,
  role: PropTypes.string,
  email: PropTypes.string,
  department: PropTypes.string,
  location: PropTypes.string,
  date_of_joining: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
});

const selfDetailsPropType = PropTypes.shape({
  name: PropTypes.string,
  mobile: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  dob: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
  age: PropTypes.number,
  premium: PropTypes.number,
});

const familyMemberPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  relation: PropTypes.string,
  dependentType: PropTypes.string,
  name: PropTypes.string,
  dob: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
  age: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  premium: PropTypes.number,
});

const coverageOptionPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  description: PropTypes.string,
  amount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
});

// SummaryRows renders `[label, value]` tuples, not objects.
const summaryRowPropType = PropTypes.arrayOf(PropTypes.node);

const formatUserDate = (value) => {
  if (!value) {
    return '-';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toISOString().slice(0, 10);
};

export const formatDobDisplay = (value) => {
  if (!value) {
    return '-';
  }

  // If already in yyyy-mm-dd format, convert to dd-mm-yyyy
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (isoMatch) {
    return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
  }

  // Fallback for other formats
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}-${month}-${year}`;
};

const buildWorkProfileItems = (userData = {}, fallbackMobile = '') => {
  const employeeNumber = userData?.employee_number || '-';
  const role = userData?.designation || userData?.role || '-';
  const email = userData?.email || '-';
  const department = userData?.department || userData?.location || '-';
  const joinedOn = formatUserDate(userData?.date_of_joining);

  return [employeeNumber, role, email, department, joinedOn, fallbackMobile].filter(
    (v) => v && v !== '-'
  );
};

export function EnrollmentHeader({ userData, mobile }) {
  const workProfileItems = buildWorkProfileItems(userData, mobile);

  return (
    <header>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Insurance Enrollment</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Fill in your details below.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Work Profile
        </span>
        {workProfileItems.map((item, index) => (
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

EnrollmentHeader.propTypes = {
  userData: userDataPropType,
  mobile: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

export const formatDeadlineDate = (value) => {
  if (!value) {
    return '-';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }

  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

export const getDaysLeftText = (value) => {
  if (!value) {
    return '-';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '-';
  }

  const now = new Date();
  const diffMs = parsed.getTime() - now.getTime();
  const days = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  return `${days} day${days === 1 ? '' : 's'} left`;
};

export function EnrollmentDeadline({
  enrollmentDeadline,
  batchName,
  batchMonth,
  policyStartDate,
  policyEndDate,
}) {
  const batchMonthReadable = formatCreatedDate(batchMonth)?.slice(3) || '';
  const deadlineLabel = formatDeadlineDate(enrollmentDeadline);
  const daysLeftLabel = getDaysLeftText(enrollmentDeadline);

  const formatBatchLabel = (raw) => {
    if (!raw) return 'Batch 1';
    const cleaned = String(raw).replaceAll('_', ' ').trim();
    return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const formatPolicyDate = (value) => {
    if (!value) return '';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      aria-label="Enrollment deadline"
    >
      <div className="min-w-0 flex items-start gap-2">
        <Calendar className="mt-0.5 size-[13px] shrink-0 text-warning" aria-hidden="true" />
        <div>
          <p className="text-xs font-medium text-foreground">
            Enrollment closes <strong className="font-semibold">{deadlineLabel}</strong>
            <span className="font-normal text-muted-foreground">
              {` - ${batchMonthReadable} ${formatBatchLabel(batchName)}`}
              {policyStartDate && policyEndDate
                ? ` (Policy tenure ${formatPolicyDate(policyStartDate)} - ${formatPolicyDate(policyEndDate)})`
                : ''}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Complete enrollment before the deadline
          </p>
        </div>
      </div>
      <span className="self-start rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-bold tabular-nums text-foreground sm:self-center">
        {daysLeftLabel}
      </span>
    </section>
  );
}

EnrollmentDeadline.propTypes = {
  enrollmentDeadline: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
  batchName: PropTypes.string,
  batchMonth: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
  policyStartDate: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
  policyEndDate: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
};

export function SelfInsuranceSection({ selfDetails }) {
  const [isExpanded, setIsExpanded] = useState(true);
  const resolvedName = selfDetails?.name || '-';
  const resolvedMobile = selfDetails?.mobile || '-';
  const resolvedFields = [
    { label: 'Date of Birth', value: formatDobDisplay(selfDetails?.dob) },
    {
      label: 'Age',
      value: Number.isFinite(selfDetails?.age) ? `${selfDetails.age} years` : '-',
    },
    {
      label: 'Premium',
      value: Number.isFinite(selfDetails?.premium)
        ? `₹${selfDetails.premium.toLocaleString('en-IN')}`
        : '-',
    },
  ];

  return (
    <section
      id="enroll-section-self"
      className="scroll-mt-28 overflow-hidden rounded-2xl border border-success/30 bg-card transition-all duration-200"
      aria-labelledby="enroll-heading-self"
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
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
          {/* <SectionStatus /> */}
          <ChevronDown
            className={`size-[15px] text-muted-foreground transition-transform ${
              isExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isExpanded ? (
        <div className="border-t border-border px-6 pb-6">
          <div className="pt-5">
            <dl className="space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                <div className="min-w-0 flex-1">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Name (as per Government ID)
                  </dt>
                  <dd className="mt-1.5 break-words text-sm font-medium text-foreground">
                    {resolvedName}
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
                      {resolvedMobile}
                    </button>
                  </dd>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-x-8 sm:gap-y-4">
                {resolvedFields.map((field) => (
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
      ) : null}
    </section>
  );
}

SelfInsuranceSection.propTypes = {
  selfDetails: selfDetailsPropType,
};

export const normalizeRelation = (r) =>
  String(r || '')
    .trim()
    .toLowerCase();

export const getDisplayRelation = (relation) => {
  const normalized = normalizeRelation(relation);
  const found = FAMILY_MEMBER_TYPES.find((t) => normalizeRelation(t.label) === normalized);
  if (found) return found.label;
  return String(relation || 'Dependent').replace(/^./, (c) => c.toUpperCase());
};

const getAvailableRelations = (members, pendingRelation = '') => {
  // Enforce max 5 members
  if (members.length >= MAX_FAMILY_MEMBERS) return [];

  const normalized = members.map((m) => normalizeRelation(m.relation));
  const pendingNormalized = normalizeRelation(pendingRelation);
  if (pendingNormalized) {
    normalized.push(pendingNormalized);
  }

  const hasFather = normalized.includes('father');
  const hasMother = normalized.includes('mother');
  const hasHusband = normalized.includes('husband');
  const hasWife = normalized.includes('wife');
  const sonCount = normalized.filter((r) => r === 'son').length;
  const daughterCount = normalized.filter((r) => r === 'daughter').length;
  const childCount = sonCount + daughterCount;

  const options = [];

  // Parents
  if (!hasFather) options.push('Father');
  if (!hasMother) options.push('Mother');

  // Spouse: mutual exclusion
  if (!hasHusband && !hasWife) {
    options.push('Husband', 'Wife');
  }

  // Children: max 2
  if (childCount < MAX_CHILDREN) {
    if (sonCount < 2) options.push('Son');
    if (daughterCount < 2) options.push('Daughter');
  }

  return options;
};

export function FamilySection({
  onFamilyMembersChange,
  initialFamilyMembers = [],
  selectedCoverage = '',
  enrollmentId = '',
  onSaveDraft,
}) {
  const [showFamilyMenu, setShowFamilyMenu] = useState(false);
  const [selectedRelation, setSelectedRelation] = useState('');
  const [editingMemberId, setEditingMemberId] = useState('');
  const [familyMembers, setFamilyMembers] = useState(initialFamilyMembers);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [familyDraft, setFamilyDraft] = useState({
    fullName: '',
    dob: '',
    age: '',
  });
  // Holds the last settled premium along with the draft it was calculated for, so a result
  // can never be shown against inputs it does not belong to.
  const [premiumResult, setPremiumResult] = useState({ key: '', premium: null, error: '' });
  const [draftError, setDraftError] = useState('');
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  const editSectionRef = useRef(null);
  const familyMenuRef = useRef(null);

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
  const canCalculatePremium = isDraftValid && selectedCoverage && enrollmentId;

  // Identifies the exact draft a premium belongs to. Empty while the draft cannot be priced.
  const premiumKey = canCalculatePremium
    ? JSON.stringify([
        selectedRelation,
        selectedCoverage,
        enrollmentId,
        familyDraft.fullName.trim(),
        familyDraft.dob,
      ])
    : '';

  // Everything shown for the premium is derived from `premiumKey`, so a result for an older
  // draft is never displayed or saved: it is simply no longer current.
  const hasCurrentPremium = Boolean(premiumKey) && premiumResult.key === premiumKey;
  const memberPremium = hasCurrentPremium ? premiumResult.premium : null;
  const memberPremiumError = hasCurrentPremium ? premiumResult.error : '';
  const isCalculatingMemberPremium = Boolean(canCalculatePremium) && !hasCurrentPremium;

  // The premium depends on every field in the request payload, so it is recalculated whenever
  // any of them changes rather than on a single field's blur. Debounced because `fullName`
  // changes on each keystroke; the cleanup drops responses whose inputs are already stale.
  useEffect(() => {
    if (!canCalculatePremium) {
      return undefined;
    }

    let isCancelled = false;

    const timerId = setTimeout(async () => {
      const memberType = FAMILY_MEMBER_TYPES.find(
        (t) => normalizeRelation(t.label) === normalizeRelation(selectedRelation)
      );

      const payload = {
        enrollment_id: enrollmentId,
        sum_insured_id: selectedCoverage,
        dependents: [
          {
            name: familyDraft.fullName.trim(),
            relationship: memberType?.relationship || selectedRelation.toLowerCase(),
            date_of_birth: familyDraft.dob,
            gender: memberType?.gender?.toLowerCase() || '',
          },
        ],
      };

      try {
        const response = await calculatePremiumFromApi(payload);
        if (isCancelled) {
          return;
        }

        const data = response?.data || response || null;
        const dependents = Array.isArray(data) ? data : data?.dependents || [];
        const rawPremium = Number(dependents[0]?.premium);

        setPremiumResult({
          key: premiumKey,
          premium: Number.isFinite(rawPremium) ? Math.round(rawPremium) : null,
          error: '',
        });
      } catch {
        if (isCancelled) {
          return;
        }

        setPremiumResult({
          key: premiumKey,
          premium: null,
          error: 'Unable to calculate premium.',
        });
      }
    }, PREMIUM_CALC_DEBOUNCE_MS);

    return () => {
      isCancelled = true;
      clearTimeout(timerId);
    };
  }, [
    canCalculatePremium,
    premiumKey,
    selectedRelation,
    selectedCoverage,
    enrollmentId,
    familyDraft.fullName,
    familyDraft.dob,
  ]);

  const handleSelectRelation = (relation) => {
    setShowFamilyMenu(false);
    setValidationAttempted(false);
    setDraftError('');
    setSelectedRelation(relation);
    setFamilyDraft({
      fullName: '',
      dob: '',
      age: '',
    });
  };

  const handleDiscard = () => {
    setValidationAttempted(false);
    setEditingMemberId('');
    setSelectedRelation('');
    setDraftError('');
    setIsSavingDraft(false);
    setFamilyDraft({
      fullName: '',
      dob: '',
      age: '',
    });
  };

  useEffect(() => {
    if (!editingMemberId) return;

    const handleClickOutside = (event) => {
      if (editSectionRef.current && !editSectionRef.current.contains(event.target)) {
        handleDiscard();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [editingMemberId]);

  useEffect(() => {
    if (!showFamilyMenu) return;

    const handleClickOutside = (event) => {
      if (familyMenuRef.current && !familyMenuRef.current.contains(event.target)) {
        setShowFamilyMenu(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowFamilyMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showFamilyMenu]);

  const handleSaveFamilyMember = async () => {
    setValidationAttempted(true);
    if (!isDraftValid || isCalculatingMemberPremium) {
      return;
    }

    const parsedAge = Number.parseInt(familyDraft.age, 10);
    const nextMember = {
      id: editingMemberId || `${selectedRelation}-${Date.now()}`,
      relation: selectedRelation,
      dependentType: selectedRelation.toLowerCase(),
      name: familyDraft.fullName.trim(),
      dob: familyDraft.dob,
      age: Number.isFinite(parsedAge) ? parsedAge : null,
      premium: memberPremium,
    };

    const nextMembers = editingMemberId
      ? familyMembers.map((member) => (member.id === editingMemberId ? nextMember : member))
      : [...familyMembers, nextMember];

    setDraftError('');
    setIsSavingDraft(true);
    try {
      await onSaveDraft(nextMembers);
    } catch (error) {
      setDraftError(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          error?.message ||
          'Failed to save draft. Please try again.'
      );
      setIsSavingDraft(false);
      return;
    }
    setIsSavingDraft(false);

    setFamilyMembers(nextMembers);
    onFamilyMembersChange(nextMembers);
    handleDiscard();
  };

  const handleEditFamilyMember = (member) => {
    const memberDob = member?.dob || '';
    const memberAge = Number.isFinite(member?.age)
      ? `${member.age} years`
      : getAgeFromDob(memberDob);

    setShowFamilyMenu(false);
    setValidationAttempted(false);
    setEditingMemberId(member?.id || '');
    setSelectedRelation(member?.relation || '');
    setDraftError('');
    setFamilyDraft({
      fullName: member?.name || '',
      dob: memberDob,
      age: memberAge,
    });
  };

  const handleRemoveFamilyMember = (memberId, memberIndex) => {
    const nextMembers = memberId
      ? familyMembers.filter((member) => member.id !== memberId)
      : familyMembers.filter((_, index) => index !== memberIndex);

    setFamilyMembers(nextMembers);
    onFamilyMembersChange(nextMembers);
    onSaveDraft(nextMembers).catch(() => {});
  };

  const getMemberDisplayName = (member) => {
    if (normalizeRelation(member.relation).startsWith('child')) {
      const children = familyMembers.filter((m) =>
        normalizeRelation(m.relation).startsWith('child')
      );
      const childIndex = children.findIndex((m) => m.id === member.id);
      return childIndex >= 0 ? `Child ${childIndex + 1}` : getDisplayRelation(member.relation);
    }
    return getDisplayRelation(member.relation);
  };

  const renderPremiumPreview = () => {
    if (isCalculatingMemberPremium) {
      return <Loader className="size-4 animate-spin text-primary" aria-hidden="true" />;
    }

    if (memberPremiumError) {
      return <span className="text-destructive">{memberPremiumError}</span>;
    }

    if (Number.isFinite(memberPremium)) {
      return (
        <>
          <IndianRupee className="size-3.5 text-foreground" aria-hidden="true" />
          <span className="font-medium text-foreground">
            {memberPremium.toLocaleString('en-IN')}
          </span>
        </>
      );
    }

    return '-';
  };

  const renderFamilyForm = () => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <label
          htmlFor="family-member-full-name"
          className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Name <span className="text-destructive">*</span>
        </label>
        <input
          id="family-member-full-name"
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
        <label
          htmlFor="family-member-dob"
          className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Date of Birth <span className="text-destructive">*</span>
        </label>
        <input
          id="family-member-dob"
          type="date"
          value={familyDraft.dob}
          disabled={!familyDraft.fullName.trim()}
          onChange={(event) => {
            const dob = event.target.value;
            setFamilyDraft((prev) => ({
              ...prev,
              dob,
              age: getAgeFromDob(dob),
            }));
          }}
          className={`h-12 w-full rounded-xl border bg-background px-4 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-50 ${
            validationAttempted && !familyDraft.dob ? 'border-destructive/70' : 'border-border'
          }`}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="family-member-age"
          className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Age (auto-calculated)
        </label>
        <input
          id="family-member-age"
          type="text"
          readOnly
          value={familyDraft.age || '-'}
          className="h-12 w-full rounded-xl border border-border bg-muted/50 px-4 text-sm text-muted-foreground outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Premium
        </span>
        <div
          className={`flex h-12 w-full items-center gap-1.5 rounded-xl border bg-muted/50 px-4 text-sm text-muted-foreground outline-none ${
            memberPremiumError ? 'border-destructive/50' : 'border-border'
          }`}
        >
          {renderPremiumPreview()}
        </div>
      </div>
    </div>
  );

  return (
    <div id="enroll-section-family" className="scroll-mt-28 space-y-4">
      {familyMembers.map((member, index) => (
        <section
          key={member.id}
          ref={editingMemberId === member.id ? editSectionRef : null}
          className={`rounded-2xl border bg-card p-5 ${
            editingMemberId === member.id ? 'border-primary/40 border-dashed' : 'border-success/30'
          }`}
        >
          {editingMemberId === member.id ? (
            <>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-2 font-semibold text-foreground">
                  Edit {getDisplayRelation(member.relation)}
                </h3>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="text-sm font-semibold text-destructive transition-colors hover:text-destructive/80"
                >
                  Discard
                </button>
              </div>
              {renderFamilyForm()}
              {draftError ? (
                <p className="mt-3 text-xs font-medium text-destructive">{draftError}</p>
              ) : null}
              <button
                type="button"
                onClick={handleSaveFamilyMember}
                disabled={!isDraftValid || isSavingDraft || isCalculatingMemberPremium}
                className="mt-5 inline-flex h-12 min-w-[220px] items-center justify-center rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingDraft ? (
                  <Loader className="mr-2 size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Update family member
              </button>
            </>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">
                  {getMemberDisplayName(member)}
                </h3>
                <div className="flex items-center gap-3">
                  {/* <SectionStatus /> */}
                  <button
                    type="button"
                    aria-label={`Edit ${getMemberDisplayName(member)}`}
                    onClick={() => handleEditFamilyMember(member)}
                    className="rounded-md border border-border bg-card p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveFamilyMember(member.id, index)}
                    aria-label={`Remove ${getMemberDisplayName(member)}`}
                    className="rounded-md border border-border bg-card p-1.5 text-destructive transition-colors hover:text-destructive/80"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
                <div className="min-w-0 col-span-2 sm:col-span-3 lg:col-span-1">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Name
                  </dt>
                  <dd className="mt-1 break-words text-sm font-medium text-foreground">
                    {member.name}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Date of Birth
                  </dt>
                  <dd className="mt-1 break-words text-sm font-medium text-foreground">
                    {formatDobDisplay(member.dob)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Age
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-foreground">{member.age || '-'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Premium
                  </dt>
                  <dd className="mt-1 flex items-center gap-1 text-sm font-medium text-foreground">
                    {Number.isFinite(member.premium) ? (
                      <>
                        <IndianRupee className="size-3 text-foreground" aria-hidden="true" />
                        {member.premium.toLocaleString('en-IN')}
                      </>
                    ) : (
                      '-'
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Relationship
                  </dt>
                  <dd className="mt-1 break-words text-sm font-medium text-foreground">
                    {getDisplayRelation(member.relation)}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </section>
      ))}

      {selectedRelation && !editingMemberId ? (
        <section className="scroll-mt-28 rounded-2xl border border-primary/40 border-dashed bg-card px-6 py-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-2 font-semibold text-foreground">
              Add {getDisplayRelation(selectedRelation)}
            </h3>
            <button
              type="button"
              onClick={handleDiscard}
              className="text-sm font-semibold text-destructive transition-colors hover:text-destructive/80"
            >
              Discard
            </button>
          </div>
          {renderFamilyForm()}
          {draftError ? (
            <p className="mt-3 text-xs font-medium text-destructive">{draftError}</p>
          ) : null}
          <button
            type="button"
            onClick={handleSaveFamilyMember}
            disabled={!isDraftValid || isSavingDraft || isCalculatingMemberPremium}
            className="mt-5 inline-flex h-12 min-w-[220px] items-center justify-center rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSavingDraft ? (
              <Loader className="mr-2 size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Save family member
          </button>
        </section>
      ) : null}

      <div className="relative" ref={familyMenuRef}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={showFamilyMenu}
          disabled={getAvailableRelations(familyMembers, selectedRelation).length === 0}
          onClick={() => setShowFamilyMenu((prev) => !prev)}
          className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-card py-3.5 text-sm font-semibold text-primary transition-all hover:border-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="size-[18px]" aria-hidden="true" />
          {getAvailableRelations(familyMembers, selectedRelation).length === 0
            ? 'All family members added'
            : 'Add Family Member'}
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
            {getAvailableRelations(familyMembers, selectedRelation).map((option) => (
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
            {getAvailableRelations(familyMembers, selectedRelation).length === 0 && (
              <p className="px-3 py-2.5 text-sm text-muted-foreground">
                All family member slots filled
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

FamilySection.propTypes = {
  onFamilyMembersChange: PropTypes.func,
  initialFamilyMembers: PropTypes.arrayOf(familyMemberPropType),
  selectedCoverage: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  enrollmentId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onSaveDraft: PropTypes.func,
};

export function CoverageSection({
  coverageOptions = [],
  isLoading,
  selectedCoverage,
  onCoverageChange,
  policyName = '-',
}) {
  const selectedCoverageInfo = coverageOptions.find((c) => c.id === selectedCoverage);

  const formatCoverageAmount = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;
  const toCoverageLabel = (option) => {
    const title = option?.name || option?.description || '-';
    return `${title} (${formatCoverageAmount(option?.amount)})`;
  };

  if (isLoading) {
    return (
      <section
        id="enroll-section-coverage"
        className="scroll-mt-28 rounded-2xl border border-border bg-card px-6 py-5 shadow-sm"
        aria-labelledby="enroll-heading-coverage"
      >
        <div className="mb-4">
          <h2 id="enroll-heading-coverage" className="text-sm font-semibold text-foreground">
            Insurance coverage selection
          </h2>
        </div>
        <div className="flex items-center justify-center py-8">
          <Loader className="size-5 animate-spin text-primary" />
          <span className="ml-2 text-sm text-muted-foreground">Loading coverage options...</span>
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
        <h2 id="enroll-heading-coverage" className="text-sm font-semibold text-foreground">
          Insurance coverage selection
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Please choose the sum insured amount for{' '}
          <strong className="font-medium text-muted-foreground">{policyName}</strong>. The same
          limit covers{' '}
          <strong className="font-medium text-muted-foreground">you and every dependent</strong> you
          save in this enrollment.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Select Coverage Amount<span className="ml-0.5 text-destructive">*</span>
        </span>
        <Select
          value={selectedCoverage}
          onValueChange={onCoverageChange}
          disabled={isLoading || coverageOptions.length === 0}
        >
          <SelectTrigger
            showChevron
            className="h-12 w-full rounded-xl border-border bg-card px-4 text-sm text-foreground transition-colors hover:border-primary focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SelectValue placeholder="Select amount">
              {selectedCoverageInfo ? toCoverageLabel(selectedCoverageInfo) : null}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="!w-[var(--trigger-width,16rem)] rounded-xl border-border bg-card p-1.5 shadow-lg">
            {coverageOptions.map((option) => (
              <SelectItem
                key={option.id}
                value={option.id}
                className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                {toCoverageLabel(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}

CoverageSection.propTypes = {
  coverageOptions: PropTypes.arrayOf(coverageOptionPropType),
  isLoading: PropTypes.bool,
  selectedCoverage: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onCoverageChange: PropTypes.func,
  policyName: PropTypes.string,
};

export function ConsentAndActions({ policyName, policyYear, onSubmit }) {
  return (
    <>
      <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/10 p-3.5">
        <Info className="mt-0.5 size-[13px] shrink-0 text-primary" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-foreground">
          By submitting, I confirm all information is accurate and consent to enrollment in the{' '}
          <strong>
            {policyName} {policyYear}
          </strong>{' '}
          under Aziro insurance benefits program.
        </p>
      </div>

      <div className="space-y-3 pb-4">
        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div />

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onSubmit}
              aria-label="Submit enrollment"
              className="flex h-12 items-center gap-2 rounded-2xl border border-primary bg-primary px-7 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-pointer"
            >
              <CircleCheck className="size-[15px]" aria-hidden="true" />
              Submit Enrollment
            </button>
          </div>
        </div>

        <p className="text-center text-[14px] text-muted-foreground">
          Complete coverage selection, Self Insurance, and family dependents to continue.
        </p>
      </div>
    </>
  );
}

ConsentAndActions.propTypes = {
  policyName: PropTypes.string,
  policyYear: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onSubmit: PropTypes.func,
};

function SummaryPanelBody({
  familyMembers: rawFamilyMembers,
  selfSummaryRows = SELF_SUMMARY_ROWS,
  totalPremium: apiTotalPremium,
  selectedCoverageAmount,
  // `fill` sizes the panel to its container and scrolls internally (desktop sticky rail).
  // The bottom sheet instead lets the panel grow to its natural height and scrolls the sheet.
  fill = true,
}) {
  const hasFamilyMembers = rawFamilyMembers?.length > 0;
  const [openSections, setOpenSections] = useState({
    self: false,
    family: false,
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const totalPremium = Number.isFinite(Number(apiTotalPremium))
    ? Math.round(Number(apiTotalPremium))
    : 0;

  const formatSummaryDob = (value) => {
    if (!value) {
      return '-';
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return value;
    }

    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getSummaryAge = (member) => {
    if (Number.isFinite(member?.age)) {
      return String(member.age);
    }

    if (!member?.dob) {
      return '-';
    }

    const dobDate = new Date(member.dob);
    if (Number.isNaN(dobDate.getTime())) {
      return '-';
    }

    const today = new Date();
    let years = today.getFullYear() - dobDate.getFullYear();
    const monthDiff = today.getMonth() - dobDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dobDate.getDate())) {
      years -= 1;
    }

    return years >= 0 ? String(years) : '-';
  };

  return (
    <div
      className={`flex min-h-0 flex-col gap-3 rounded-2xl border border-border/90 bg-gradient-to-b from-card to-muted/50 p-4 shadow-xl shadow-border/25 ${
        fill ? 'h-full' : ''
      }`}
    >
      {/* Premium Summary */}
      <div
        className="rounded-xl border border-primary/20 px-4 py-3"
        style={{
          background:
            'linear-gradient(135deg, color-mix(in srgb, var(--primary) 6%, var(--card)) 0%, color-mix(in srgb, var(--primary) 12%, var(--card)) 100%)',
        }}
      >
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-primary/70">
          Total premium
        </p>
        <div className="flex items-end justify-between gap-2">
          <div className="flex items-baseline gap-0.5">
            <IndianRupee className="mb-0.5 size-[18px] text-primary" strokeWidth={2.5} />
            <span className="text-2xl font-bold leading-none tabular-nums text-primary">
              {totalPremium.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-primary/10 pt-2.5 text-primary/90">
          <p className="text-[10px]">
            {rawFamilyMembers?.length || 0} member{rawFamilyMembers?.length !== 1 ? 's' : ''}
          </p>
          <p className="text-[10px] font-extrabold">
            Sum Insured:{' '}
            {Number.isFinite(Number(selectedCoverageAmount))
              ? `₹${(Number(selectedCoverageAmount) / 100000).toFixed(1)}L`
              : '-'}
          </p>
        </div>
      </div>

      <div
        className={`flex min-h-0 flex-col gap-3 pr-1 ${
          fill ? 'flex-1 overflow-y-auto [scrollbar-gutter:stable]' : ''
        }`}
      >
        <div className="rounded-xl border border-border/80 bg-muted/30 transition-all duration-200">
          <button
            type="button"
            onClick={() => toggleSection('self')}
            aria-expanded={openSections.self}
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
                className={`size-[14px] text-muted-foreground transition-transform ${
                  openSections.self ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </div>
          </button>
          {openSections.self ? (
            <div className="border-t border-border/60 px-3 pb-3 pt-1">
              <SummaryRows rows={selfSummaryRows} />
            </div>
          ) : null}
        </div>

        {/* Family Members Section */}
        {hasFamilyMembers ? (
          <div className="rounded-xl border border-border/80 bg-muted/30 transition-all duration-200">
            <button
              type="button"
              onClick={() => toggleSection('family')}
              aria-expanded={openSections.family}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                  <Shield className="size-[15px]" aria-hidden="true" />
                </div>
                <span className="truncate text-xs font-bold uppercase tracking-wide text-foreground/80">
                  Family Members ({rawFamilyMembers.length})
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <CircleCheck className="size-[14px] text-success" aria-hidden="true" />
                <ChevronDown
                  className={`size-[14px] text-muted-foreground transition-transform ${
                    openSections.family ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>
            {openSections.family ? (
              <div className="border-t border-border/60 px-3 pb-3 pt-1">
                <div className="space-y-2">
                  {rawFamilyMembers.map((member, index) => (
                    <div
                      key={member.id || `${member.relation}-${index}`}
                      className="rounded-lg border border-border/70 bg-card/50 px-3 py-2"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-wide text-foreground/80">
                        {getDisplayRelation(member.relation)}
                      </p>

                      <div className="mt-2 divide-y divide-border/40 text-[11px]">
                        <div className="flex items-center justify-between py-1.5">
                          <span className="font-semibold text-muted-foreground">Name</span>
                          <span className="font-semibold text-foreground">
                            {member.name || '-'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <span className="font-semibold text-muted-foreground">DOB</span>
                          <span className="font-semibold text-foreground">
                            {formatSummaryDob(member.dob)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <span className="font-semibold text-muted-foreground">Age</span>
                          <span className="font-semibold text-foreground">
                            {getSummaryAge(member)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <span className="font-semibold text-muted-foreground">Premium</span>
                          <span className="flex items-center gap-1 font-semibold text-foreground">
                            {Number.isFinite(member.premium) ? (
                              <>
                                <IndianRupee
                                  className="size-3 text-foreground"
                                  aria-hidden="true"
                                />
                                {member.premium.toLocaleString('en-IN')}
                              </>
                            ) : (
                              '-'
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const summaryPanelPropTypes = {
  familyMembers: PropTypes.arrayOf(familyMemberPropType),
  selfSummaryRows: PropTypes.arrayOf(summaryRowPropType),
  totalPremium: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  selectedCoverageAmount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

SummaryPanelBody.propTypes = {
  ...summaryPanelPropTypes,
  fill: PropTypes.bool,
};

export function StickySummary(props) {
  return (
    <aside className="hidden lg:sticky lg:top-4 lg:flex lg:flex-col lg:min-h-0 lg:self-start overflow-hidden max-h-[calc(100dvh-2rem)]">
      <SummaryPanelBody {...props} />
    </aside>
  );
}

StickySummary.propTypes = summaryPanelPropTypes;

export function MobileSummaryButton(props) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border/30 bg-foreground px-5 py-3 text-sm font-semibold text-background shadow-lg shadow-foreground/25 transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:hidden"
        >
          <PanelRightOpen className="size-4" aria-hidden="true" />
          View live summary
        </button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="flex max-h-[85dvh] flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-2xl border-border bg-background p-4 lg:hidden"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="text-base">Live summary</SheetTitle>
        </SheetHeader>
        <SummaryPanelBody {...props} fill={false} />
      </SheetContent>
    </Sheet>
  );
}

MobileSummaryButton.propTypes = summaryPanelPropTypes;
