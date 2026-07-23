import { Fingerprint, Network, GitMerge, GitCommitVertical, Clock } from 'lucide-react';

import { cn } from '@/lib/utils';
import { fmtDur } from '@/lib/signal/format';

// DimensionCards — the "five dimensions" grid from the Correlation view of the
// prototype (aziron-signal/web/index.html #view-correlation). Each card shows one
// weighted scoring dimension: icon, label, the weight as a percentage + bar, a
// plain-language description, and the mono "how it's computed" footnote. Values
// are 100% live from signalApi.config() (weights + windows + active_profile), so
// an edit in the ThresholdTuner is reflected on the next poll.

// Card definitions mirror the prototype's `dims` array 1:1. `weightKey` selects
// the live weight; `note()` composes the computed-detail line from config.
const DIMENSIONS = [
  {
    icon: Fingerprint,
    weightKey: 'signature',
    label: 'Root-cause signature',
    desc: 'Same failure class on the same resource & environment.',
    note: () => 'md5(class|resource|env) — hash match attaches regardless of time gap',
  },
  {
    icon: Network,
    weightKey: 'topology',
    label: 'Topology / dependency',
    desc: 'Events on services in the same dependency chain.',
    note: () => 'ancestor/descendant traversal; children suppress under a parent incident',
  },
  {
    icon: GitMerge,
    weightKey: 'causal',
    label: 'Causal chain',
    desc: 'Error patterns that logically follow from each other.',
    note: () => 'rule engine below — ≥2 distinct steps correlate, ties → most specific chain',
  },
  {
    icon: GitCommitVertical,
    weightKey: 'change',
    label: 'Change anchor',
    desc: 'A deployment or config change links subsequent failures.',
    note: (cfg) =>
      `Jenkins build / CloudTrail change ≤${fmtDur(cfg?.windows?.change_lookback_sec)} before the first alert`,
  },
  {
    icon: Clock,
    weightKey: 'temporal',
    label: 'Temporal proximity',
    desc: 'Supporting signal only — never starts a new incident.',
    note: (cfg) => `tiers scale with the ${cfg?.active_profile || 'active'} window profile`,
  },
];

export default function DimensionCards({ config }) {
  const weights = config?.weights || {};

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {DIMENSIONS.map((dim) => {
        const Icon = dim.icon;
        const weight = Number(weights[dim.weightKey]) || 0;
        const pctValue = Math.round(weight * 100);
        return (
          <div
            key={dim.weightKey}
            className="flex flex-col rounded-xl border border-border bg-card p-4"
          >
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-[12px] font-semibold text-muted-foreground">{dim.label}</span>
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-foreground">{pctValue}%</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                style={{ width: `${Math.min(100, Math.max(0, pctValue))}%` }}
              />
            </div>
            <p className="mt-3 text-[11.5px] leading-snug text-muted-foreground">{dim.desc}</p>
            <p
              className={cn(
                'mt-2 border-t border-dashed border-border pt-2 font-mono text-[9.5px] leading-snug text-muted-foreground'
              )}
            >
              {dim.note(config)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
