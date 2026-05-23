import { useState } from 'react';
import { Building2, X, Save, Edit2, CheckCircle2 } from 'lucide-react';
import { DEFAULT_INSURER } from '../common/data';
import { FormField } from './FormField';
import { TextInput } from './TextInput';
import { SelectInput } from './SelectInput';
import { InsurerStatusChips } from './InsurerStatusChips';
import { SectionCard } from './SectionCard';

function InsurerSectionActions({ editing, saved, onStartEdit, onCancelEdit, onSave }) {
  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={onCancelEdit}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
        >
          <X size={13} />
          <span>Cancel</span>
        </button>
        <button
          onClick={onSave}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <Save size={13} />
          <span>Save</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {saved && (
        <span className="flex items-center gap-1 text-xs text-success">
          <CheckCircle2 size={13} />
          <span>Changes saved</span>
        </span>
      )}
      <button
        onClick={onStartEdit}
        className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
      >
        <Edit2 size={13} />
        <span>Edit</span>
      </button>
    </div>
  );
}

export function InsurerSection() {
  const [data, setData] = useState(DEFAULT_INSURER);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data);
  const [saved, setSaved] = useState(false);

  const field = (key) => ({
    value: editing ? draft[key] : data[key],
    onChange: (v) => setDraft((d) => ({ ...d, [key]: v })),
    disabled: !editing,
  });

  const handleSave = () => {
    setData(draft);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setDraft(data);
  };

  const handleStartEdit = () => {
    setEditing(true);
    setDraft(data);
  };

  return (
    <SectionCard
      icon={Building2}
      title="Health Insurer Details"
      subtitle="Provide details of your health insurance provider and policy"
      action={
        <InsurerSectionActions
          editing={editing}
          saved={saved}
          onStartEdit={handleStartEdit}
          onCancelEdit={handleCancelEdit}
          onSave={handleSave}
        />
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <FormField label="Insurer Name" required>
          <TextInput {...field('name')} placeholder="e.g. Star Health Insurance" />
        </FormField>

        <FormField label="Policy Number" required>
          <TextInput {...field('policyNumber')} placeholder="e.g. P/161123/01/2026/..." />
        </FormField>
        <FormField label="Policy Type" required>
          <SelectInput
            value={editing ? draft.policyType : data.policyType}
            onChange={(v) => setDraft((d) => ({ ...d, policyType: v }))}
            options={[
              { value: 'group', label: 'Group Mediclaim' },
              { value: 'individual', label: 'Individual' },
              { value: 'family_floater', label: 'Family Floater' },
              { value: 'top_up', label: 'Top-up / Super Top-up' },
            ]}
          />
        </FormField>
        <FormField label="Contact Person">
          <TextInput {...field('contactPerson')} placeholder="e.g. Ramesh Subramaniam" />
        </FormField>
        <FormField label="Contact Email">
          <TextInput {...field('contactEmail')} type="email" placeholder="rm@insurer.com" />
        </FormField>
        <FormField label="Contact Phone">
          <TextInput {...field('contactPhone')} placeholder="+91 XXXXX XXXXX" />
        </FormField>
        <FormField label="Policy Effective Date" required>
          <TextInput {...field('effectiveDate')} type="date" />
        </FormField>
        <FormField label="Policy Expiry Date" required>
          <TextInput {...field('expiryDate')} type="date" />
        </FormField>
        <FormField label="Sum insured per member (₹/year)">
          <TextInput {...field('maxCoverage')} type="number" placeholder="500000" />
        </FormField>
        <FormField label="TPA name" hint="TPA (third-party administrator) handles claims">
          <TextInput {...field('tpaName')} placeholder="e.g. Medi Assist" />
        </FormField>
        <FormField label="Network Hospitals">
          <TextInput {...field('networkHospitals')} placeholder="e.g. 8,200+" />
        </FormField>
      </div>

      {!editing && <InsurerStatusChips data={data} />}
    </SectionCard>
  );
}
