import { GitMerge, Pencil, Trash2, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

// ChainList — the causal-chain rules list from the Correlation view of the
// prototype (aziron-signal/web/index.html #chainList). One card per chain: name +
// a BUILTIN/CUSTOM badge, a "used by N incidents" pill (derived from the live
// incident list), the ordered step chips (class → class → …), the root-cause
// template, and remediation. Actions: edit (any), delete (custom only), and an
// enable toggle that PUTs {enabled} immediately. Purely presentational — the
// mutations live in useSignalCorrelation.

function ChainSteps({ steps = [] }) {
  if (!steps.length) {
    return <span className="text-[11px] text-muted-foreground">no steps</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
      {steps.map((step, i) => (
        <span key={`${step}-${i}`} className="inline-flex items-center gap-1">
          <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-1 font-mono text-[10.5px] font-bold text-foreground">
            {step}
          </span>
          {i < steps.length - 1 ? (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          ) : null}
        </span>
      ))}
    </div>
  );
}

export default function ChainList({ chains = [], useCounts = {}, onEdit, onToggle, onDelete }) {
  if (!chains.length) {
    return (
      <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        No causal chains configured yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {chains.map((chain) => {
        const used = useCounts[chain.name] || 0;
        return (
          <div key={chain.name} className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
              <GitMerge className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">{chain.name}</span>
              <span
                className={cn(
                  'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                  chain.builtin
                    ? 'border-border bg-muted/50 text-muted-foreground'
                    : 'border-primary/30 bg-primary/10 text-primary'
                )}
              >
                {chain.builtin ? 'Builtin · chains.yaml' : 'Custom · created here'}
              </span>
              {used ? (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  used by {used} incident{used > 1 ? 's' : ''}
                </span>
              ) : null}
              <div className="ml-auto flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5"
                  onClick={() => onEdit?.(chain.name)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                {chain.builtin ? null : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 text-destructive hover:text-destructive"
                    onClick={() => onDelete?.(chain.name)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                )}
                <label className="inline-flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
                  <Switch
                    checked={Boolean(chain.enabled)}
                    onCheckedChange={(checked) => onToggle?.(chain.name, checked)}
                    aria-label={`Toggle ${chain.name}`}
                  />
                  enabled
                </label>
              </div>
            </div>
            <div className="space-y-3 px-4 py-3">
              <ChainSteps steps={chain.steps} />
              <div className="text-[11.5px] text-muted-foreground">
                <span className="font-semibold text-foreground">Root cause template: </span>
                <span className="font-mono text-[10.5px]">{chain.root_cause || '—'}</span>
              </div>
              {chain.remediation?.length ? (
                <div className="text-[11.5px] text-muted-foreground">
                  <span className="font-semibold text-foreground">Remediation: </span>
                  {chain.remediation.join(' · ')}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
