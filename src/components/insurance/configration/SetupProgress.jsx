import { cn } from '@/lib/utils';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';

const DEFAULT_DOCS = [
  {
    id: 1,
    name: 'Group_Mediclaim_Policy_2026.pdf',
    type: 'Policy Document',
    size: '2.4 MB',
    date: '2026-03-28',
    status: 'verified',
  },
  {
    id: 2,
    name: 'SLA_StarHealth_FY2026.pdf',
    type: 'Insurer SLA',
    size: '1.1 MB',
    date: '2026-03-28',
    status: 'verified',
  },
  {
    id: 3,
    name: 'Employee_Enrollment_Form.docx',
    type: 'Enrollment Form',
    size: '340 KB',
    date: '2026-04-01',
    status: 'verified',
  },
  {
    id: 4,
    name: 'Claim_Procedure_Handbook.pdf',
    type: 'Claims Guide',
    size: '5.2 MB',
    date: '2026-04-01',
    status: 'pending',
  },
];

const DEFAULT_SLABS = [
  { id: 1, ageFrom: 18, ageTo: 25, premium: 12000 },
  { id: 2, ageFrom: 26, ageTo: 35, premium: 18000 },
  { id: 3, ageFrom: 36, ageTo: 45, premium: 26000 },
  { id: 4, ageFrom: 46, ageTo: 55, premium: 38000 },
  { id: 5, ageFrom: 56, ageTo: 65, premium: 54000 },
  { id: 6, ageFrom: 66, ageTo: 75, premium: 78000 },
  { id: 7, ageFrom: 76, ageTo: 99, premium: 112000 },
];

const DEFAULT_FALLBACK_COVERAGE = { sumInsured: 200000 };

const DEFAULT_INSURER = {
  name: 'Star Health and Allied Insurance',
  policyNumber: 'P/161123/01/2026/004821',
  contactPerson: 'Ramesh Subramaniam',
  contactEmail: 'ramesh.s@starhealth.in',
  contactPhone: '+91 98400 12345',
  hrContactPerson: 'Priya Nair',
  hrContactEmail: 'priya.nair@company.com',
  hrContactPhone: '+91 98765 43210',
  effectiveDate: '2026-04-01',
  expiryDate: '2027-03-31',
};
function isValidEmail(v) {
  if (!v?.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

function isValidEmailField(v) {
  if (!v?.trim()) return true;
  return isValidEmail(v);
}

function validateInsurer(draft) {
  const errors = {};
  if (!draft.name?.trim()) errors.name = 'Enter the insurer name.';
  if (!draft.policyNumber?.trim()) errors.policyNumber = 'Enter the policy number.';
  if (!draft.effectiveDate) errors.effectiveDate = 'Enter the effective date.';
  if (!draft.expiryDate) errors.expiryDate = 'Enter the expiry date.';
  if (draft.effectiveDate && draft.expiryDate && draft.expiryDate < draft.effectiveDate) {
    errors.expiryDate = 'Expiry date must be the same as or after the effective date.';
  }
  if (!isValidEmailField(draft.contactEmail))
    errors.contactEmail = 'Enter a valid email (example@company.com).';
  if (!isValidEmailField(draft.hrContactEmail))
    errors.hrContactEmail = 'Enter a valid email (example@company.com).';
  return errors;
}

function slabsValidationError(slabs) {
  const sorted = [...slabs].sort((a, b) => Number(a.ageFrom) - Number(b.ageFrom));
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const from = Number(s.ageFrom);
    const to = Number(s.ageTo);
    if (Number.isNaN(from) || Number.isNaN(to) || from > to) {
      return `Age band ${s.ageFrom}–${s.ageTo} is invalid. Minimum age must be less than or equal to maximum.`;
    }
    if (Number(s.premium) <= 0) return 'Enter a premium greater than ₹0 for each age band.';
    if (i > 0) {
      const prev = sorted[i - 1];
      if (from <= Number(prev.ageTo)) {
        return `Age band ${from}–${to} overlaps with ${prev.ageFrom}–${prev.ageTo}. Adjust the ranges so they don't overlap.`;
      }
      if (from > Number(prev.ageTo) + 1) {
        const missingFrom = Number(prev.ageTo) + 1;
        const missingTo = from - 1;
        if (missingFrom === missingTo) {
          return `Age ${missingFrom} isn't covered. Extend a band or add a new one.`;
        }
        return `Ages ${missingFrom}–${missingTo} aren't covered. Extend a band or add a new one.`;
      }
    }
  }
  return null;
}

function computeSetupStatus({ insurer, defaultCoverage, slabs, docs }) {
  const insurerOk = !Object.keys(validateInsurer(insurer)).length;
  const defaultOk = Number(defaultCoverage.sumInsured) > 0;
  const premiumOk = slabs.length > 0 && !slabsValidationError(slabs);
  const documentsOk = docs.length > 0 && docs.every((d) => d.status === 'verified');
  return {
    insurer: insurerOk,
    defaultCoverage: defaultOk,
    premium: premiumOk,
    windows: true,
    documents: documentsOk,
  };
}

//TODO: the completed mark is supposed to come from api
export default function SetupProgress() {
  const [insurerData, setInsurerData] = useState(DEFAULT_INSURER);
  const [defaultCoverage, setDefaultCoverage] = useState(DEFAULT_FALLBACK_COVERAGE);
  const [slabs, setSlabs] = useState(DEFAULT_SLABS);
  const [docs, setDocs] = useState(DEFAULT_DOCS);

  const status = computeSetupStatus({
    insurer: insurerData,
    defaultCoverage,
    slabs,
    docs,
  });

  const items = [
    { key: 'insurer', label: 'Insurer & contacts' },
    { key: 'defaultCoverage', label: 'Default coverage' },
    { key: 'premium', label: 'Premium by age' },
    { key: 'windows', label: 'Enrollment windows' },
    // {
    //   key: 'documents',
    //   label: status.documents ? 'All documents verified' : 'Review documents',
    // },
  ];
  const done = items.filter((i) => status[i.key]).length;

  return (
    <div
      className="rounded-2xl border border-border bg-muted/20 px-4 py-3 mb-5"
      role="status"
      aria-label={`Setup progress: ${done} of ${items.length} complete`}
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-xs font-semibold text-foreground">Setup progress</p>
        <span className="text-[11px] text-muted-foreground">
          {done} of {items.length} complete
        </span>
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map(({ key, label }) => (
          <li
            key={key}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border',
              status[key]
                ? 'bg-success/10 text-success border-success/25'
                : 'bg-background text-muted-foreground border-border'
            )}
          >
            {status[key] ? (
              <CheckCircle2 size={11} aria-hidden />
            ) : (
              <AlertCircle size={11} aria-hidden />
            )}
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
