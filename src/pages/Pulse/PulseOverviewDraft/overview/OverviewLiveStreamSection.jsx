import { Activity } from 'lucide-react';

import { cn } from '@/lib/utils';
import { SectionCard } from '../shared';
import { fmtAge, useMetric } from '../overviewDraftData';

export default function OverviewLiveStreamSection() {
  const stream = useMetric('stream', '/api/v1/pulse/activity/stream-recent');
  const dashboard = useMetric('dashboard', '/api/v1/pulse/dashboard'); // risk_recall (shadow tile)
  const ev = stream.data?.events || [];
  const riskRecall = dashboard.data?.risk_recall ?? null; // null => shadow mode

  return (
    <SectionCard
      id="live-stream"
      title="Live stream"
      icon={Activity}
      blurb="Recent session events (realtime) + estate risk-model recall. Ignores the range/repo filter."
    >
      {/* Risk-model tile — shadow state until a repo is calibrated. */}
      <div
        data-metric="risk_recall"
        className="mb-4 rounded-lg border border-dashed bg-muted/20 p-3"
      >
        <div className="text-xs text-muted-foreground">Risk model · faulty-change recall</div>
        <div
          className={cn(
            'value mt-1 text-2xl font-semibold tabular-nums',
            riskRecall == null && 'text-muted-foreground/50'
          )}
        >
          {riskRecall == null ? 'Shadow' : `${(riskRecall * 100).toFixed(0)}%`}
        </div>
        <div className="mt-0.5 text-[11px] text-muted-foreground/70">
          {riskRecall == null
            ? 'no repo calibrated yet — running in shadow mode'
            : 'estate recall, weighted by faulty changes'}
        </div>
      </div>

      <div data-table="live-stream" className="rounded-lg border">
        <div className="flex items-center justify-between border-b px-4 py-2">
          <div className="text-sm font-medium">Recent activity</div>
          <span className="text-[11px] text-muted-foreground/70">realtime · last {ev.length}</span>
        </div>
        {ev.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-muted-foreground">
            No recent session activity.
          </div>
        ) : (
          <ul className="divide-y">
            {ev.map((e, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-2 text-sm">
                <span
                  title={e.status}
                  className={cn(
                    'inline-block h-2 w-2 shrink-0 rounded-full',
                    e.status === 'error'
                      ? 'bg-red-500'
                      : e.status === 'warning'
                        ? 'bg-amber-500'
                        : e.status === 'success'
                          ? 'bg-emerald-500'
                          : 'bg-sky-500'
                  )}
                />
                <span className="truncate">{e.label}</span>
                {e.repo && <span className="truncate text-xs text-muted-foreground">{e.repo}</span>}
                <span className="ml-auto shrink-0 tabular-nums text-xs text-muted-foreground/70">
                  {fmtAge(e.age_seconds)} ago
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}
