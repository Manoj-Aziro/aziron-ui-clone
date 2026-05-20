import { useState } from 'react';
import { Clock, X, Save, Edit2, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEFAULT_BATCH_CFG } from '../common/data';
import { SectionCard } from './SectionCard';
import { FormField } from './FormField';
import { TextInput } from './TextInput';
import { SelectInput } from './SelectInput';

export function BatchDurationSection() {
  const [cfg, setCfg] = useState(DEFAULT_BATCH_CFG);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(cfg);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setCfg(draft);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };
  const f = (key) => ({
    value: editing ? draft[key] : cfg[key],
    onChange: (v) => setDraft((d) => ({ ...d, [key]: v })),
    disabled: !editing,
  });

  return (
    <SectionCard
      icon={Clock}
      title="Enrollment windows"
      subtitle="How long employees have to enroll each period, and when reminders go out"
      action={
        editing ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setEditing(false);
                setDraft(cfg);
              }}
              className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
            >
              <X size={13} /> Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Save size={13} /> Save
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {saved && (
              <span className="flex items-center gap-1 text-xs text-success">
                <CheckCircle2 size={13} /> Changes saved
              </span>
            )}
            <button
              onClick={() => {
                setEditing(true);
                setDraft(cfg);
              }}
              className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
            >
              <Edit2 size={13} /> Edit
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Enrollment frequency" required>
            <SelectInput
              value={editing ? draft.cycleType : cfg.cycleType}
              onChange={(v) => setDraft((d) => ({ ...d, cycleType: v }))}
              options={[{ value: 'bimonthly', label: 'Twice per month' }]}
            />
          </FormField>
          <FormField
            label="Window length (days)"
            hint="How many days each enrollment period stays open"
          >
            <TextInput {...f('durationDays')} type="number" placeholder="15" />
          </FormField>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="First window starts on day" hint="1 = 1st of the month">
            <TextInput {...f('firstBatchStart')} type="number" placeholder="1" />
          </FormField>
          <FormField
            label="Grace period (days)"
            hint="Extra days you still accept late enrollments"
          >
            <TextInput {...f('gracePeriodDays')} type="number" placeholder="2" />
          </FormField>
        </div>

        {/* Reminder toggle */}
        <div className="flex items-start justify-between p-4 rounded-xl border border-border bg-muted/20">
          <div>
            <p className="text-xs font-semibold text-foreground">Send email reminders</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Remind employees who haven&apos;t enrolled before the window closes
            </p>
          </div>
          <button
            type="button"
            disabled={!editing}
            aria-label={
              (editing ? draft : cfg).autoReminders
                ? 'Turn off email reminders'
                : 'Turn on email reminders'
            }
            onClick={() => setDraft((d) => ({ ...d, autoReminders: !d.autoReminders }))}
            className={cn(
              'relative inline-flex h-5 w-9 items-center rounded-full border transition-colors flex-shrink-0 mt-0.5',
              (editing ? draft : cfg).autoReminders
                ? 'bg-primary border-primary'
                : 'bg-muted border-border',
              !editing && 'opacity-60 cursor-not-allowed'
            )}
          >
            <span
              className={cn(
                'inline-block size-3.5 rounded-full bg-white shadow transition-transform',
                (editing ? draft : cfg).autoReminders ? 'translate-x-[18px]' : 'translate-x-[2px]'
              )}
            />
          </button>
        </div>

        {(editing ? draft : cfg).autoReminders && (
          <FormField
            label="Remind how many days before close?"
            hint="Employees receive an email this many days before the window closes"
          >
            <TextInput {...f('reminderDaysBefore')} type="number" placeholder="3" />
          </FormField>
        )}

        <FormField label="Internal notes">
          <textarea
            value={editing ? draft.notes : cfg.notes}
            onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
            disabled={!editing}
            rows={2}
            placeholder="Notes for your team (not shown to employees)"
            className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed resize-none"
          />
        </FormField>
      </div>
    </SectionCard>
  );
}
