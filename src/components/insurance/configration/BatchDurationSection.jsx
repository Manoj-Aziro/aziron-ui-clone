import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@/lib/react-query-shim';
import { Clock, X, Save, Edit2, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Form, FormField, FormItem, FormLabel, FormControl } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SectionCard } from './SectionCard';
import { fetchBatchConfig, updateBatchConfig } from './api-batch-config';

const BATCH_CONFIG_QUERY_KEY = ['batch-config'];

const FIELD_CLASSNAME =
  'rounded-xl border-border bg-background text-sm shadow-none focus-visible:ring-2 focus-visible:ring-primary/30';

export function BatchDurationSection() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: BATCH_CONFIG_QUERY_KEY,
    queryFn: fetchBatchConfig,
  });

  const form = useForm({
    mode: 'onChange',
  });

  useEffect(() => {
    if (data) {
      form.reset(data);
    }
  }, [data, form]);

  const mutation = useMutation({
    mutationFn: updateBatchConfig,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BATCH_CONFIG_QUERY_KEY });
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const handleSave = (values) => {
    mutation.mutate(values);
  };

  const handleCancelEdit = () => {
    if (data) {
      form.reset(data);
    }
    setEditing(false);
  };

  const handleStartEdit = () => {
    if (data) {
      form.reset(data);
    }
    setEditing(true);
    setSaved(false);
  };

  const showActions = !isLoading && !isError;
  const autoReminders = form.watch('autoReminders');

  return (
    <SectionCard
      id="section-windows"
      icon={Clock}
      title="Enrollment windows"
      subtitle="How long employees have to enroll each period, and when reminders go out"
      action={
        showActions ? (
          editing ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={handleCancelEdit}
                className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <X size={13} /> Cancel
              </button>
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={form.handleSubmit(handleSave)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
                type="button"
                onClick={handleStartEdit}
                className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
              >
                <Edit2 size={13} /> Edit
              </button>
            </div>
          )
        ) : null
      }
    >
      {isLoading && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/3 rounded-md bg-secondary" />
              <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/2 rounded-md bg-secondary" />
              <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-2/3 rounded-md bg-secondary" />
              <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/2 rounded-md bg-secondary" />
              <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
            </div>
          </div>
          <Skeleton className="h-16 w-full rounded-xl bg-secondary" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-1/4 rounded-md bg-secondary" />
            <Skeleton className="h-20 w-full rounded-xl bg-secondary" />
          </div>
        </div>
      )}

      {isError && (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <p className="text-sm text-destructive">
            {error?.message || 'Failed to load batch configuration.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {data && (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="cycleType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Enrollment frequency *</FormLabel>
                    {isLoading ? (
                      <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
                    ) : (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={!editing}
                      >
                        <FormControl>
                          <SelectTrigger className={`w-full h-9 ${FIELD_CLASSNAME}`}>
                            <SelectValue placeholder="Select frequency" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="bimonthly">Twice per month</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="durationDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Window length (days)</FormLabel>
                    <p className="text-[11px] text-muted-foreground">
                      How many days each enrollment period stays open
                    </p>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
                      ) : (
                        <Input
                          {...field}
                          type="number"
                          disabled={!editing}
                          placeholder="15"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="firstBatchStart"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>First window starts on day</FormLabel>
                    <p className="text-[11px] text-muted-foreground">1 = 1st of the month</p>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
                      ) : (
                        <Input
                          {...field}
                          type="number"
                          disabled={!editing}
                          placeholder="1"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="gracePeriodDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Grace period (days)</FormLabel>
                    <p className="text-[11px] text-muted-foreground">
                      Extra days you still accept late enrollments
                    </p>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
                      ) : (
                        <Input
                          {...field}
                          type="number"
                          disabled={!editing}
                          placeholder="2"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />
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
                aria-label={autoReminders ? 'Turn off email reminders' : 'Turn on email reminders'}
                onClick={() =>
                  form.setValue('autoReminders', !autoReminders, { shouldDirty: true })
                }
                className={cn(
                  'relative inline-flex h-5 w-9 items-center rounded-full border transition-colors flex-shrink-0 mt-0.5',
                  autoReminders ? 'bg-primary border-primary' : 'bg-muted border-border',
                  !editing && 'opacity-60 cursor-not-allowed'
                )}
              >
                <span
                  className={cn(
                    'inline-block size-3.5 rounded-full bg-white shadow transition-transform',
                    autoReminders ? 'translate-x-[18px]' : 'translate-x-[2px]'
                  )}
                />
              </button>
            </div>

            {autoReminders && (
              <FormField
                control={form.control}
                name="reminderDaysBefore"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Remind how many days before close?</FormLabel>
                    <p className="text-[11px] text-muted-foreground">
                      Employees receive an email this many days before the window closes
                    </p>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className="h-9 w-full rounded-xl bg-secondary" />
                      ) : (
                        <Input
                          {...field}
                          type="number"
                          disabled={!editing}
                          placeholder="3"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Internal notes</FormLabel>
                  <FormControl>
                    {isLoading ? (
                      <Skeleton className="h-20 w-full rounded-xl bg-secondary" />
                    ) : (
                      <textarea
                        {...field}
                        disabled={!editing}
                        rows={2}
                        placeholder="Notes for your team (not shown to employees)"
                        className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                      />
                    )}
                  </FormControl>
                </FormItem>
              )}
            />
          </form>
        </Form>
      )}
    </SectionCard>
  );
}
