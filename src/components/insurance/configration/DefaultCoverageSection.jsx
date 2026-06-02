import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@/lib/react-query-shim';
import { ShieldCheck, X, Save, Edit2, CheckCircle2, Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { fetchDefaultCoverage, updateDefaultCoverage } from './api-default-coverage';

const COVERAGE_QUERY_KEY = ['default-coverage'];

const FIELD_CLASSNAME =
  'rounded-xl border-border bg-background text-sm shadow-none focus-visible:ring-2 focus-visible:ring-primary/30';

export function DefaultCoverageSection() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: COVERAGE_QUERY_KEY,
    queryFn: fetchDefaultCoverage,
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
    mutationFn: updateDefaultCoverage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COVERAGE_QUERY_KEY });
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

  return (
    <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6 p-5 rounded-2xl bg-card border border-border">
      {/* Left: icon + title + description */}
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <ShieldCheck size={18} className="text-primary" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            Default coverage for missed enrollments
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Auto-applied when an employee doesn&apos;t enroll before the window plus grace period
            closes. Individual coverage, employer-paid.
          </p>
        </div>
      </div>

      {/* Right: input + actions */}
      <div className="flex items-center gap-2 flex-shrink-0 md:w-[360px]">
        <div className="flex-1">
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
            Sum insured (₹)
          </label>

          {isLoading && <Skeleton className="h-9 w-full rounded-xl bg-secondary" />}

          {isError && (
            <div className="flex items-center gap-2">
              <p className="text-xs text-destructive">Failed to load</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                Retry
              </button>
            </div>
          )}

          {data && (
            <Input
              {...form.register('sumInsured')}
              type="number"
              disabled={!editing}
              placeholder="200000"
              className={FIELD_CLASSNAME}
            />
          )}
        </div>

        <div className="flex items-center gap-1.5 self-end">
          {editing ? (
            <>
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={handleCancelEdit}
                aria-label="Cancel"
                className="size-9 rounded-xl text-muted-foreground border border-border hover:bg-muted transition-colors flex items-center justify-center disabled:opacity-50"
              >
                <X size={14} />
              </button>
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={form.handleSubmit(handleSave)}
                aria-label="Save"
                className="size-9 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center justify-center disabled:opacity-50"
              >
                {mutation.isPending ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
              </button>
            </>
          ) : (
            <>
              {saved && <CheckCircle2 size={14} className="text-success mr-1" aria-label="Saved" />}
              <button
                type="button"
                onClick={handleStartEdit}
                aria-label="Edit default coverage"
                className="size-9 rounded-xl text-muted-foreground border border-border hover:bg-muted transition-colors flex items-center justify-center"
              >
                <Edit2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
