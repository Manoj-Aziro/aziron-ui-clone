import { Activity } from 'lucide-react';

import { SectionCard, Tile } from '../shared';
import { useMetric, fmt } from '../overviewDraftData';

export default function OverviewLiveOperationsSection() {
  const activity = useMetric('activity', '/api/v1/pulse/activity/summary');
  const inbox = useMetric('inbox', '/api/v1/pulse/inbox/summary');
  const a = activity.data || {};
  const inb = inbox.data || {};

  return (
    <SectionCard
      id="live-operations"
      title="Live operations — now"
      icon={Activity}
      blurb="Real-time run state (activity/summary) — ignores the range/repo filter."
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile
          metric="runs_today"
          label="Runs today"
          value={fmt(a.runs_today)}
          loading={activity.isFetching}
          hint="sessions created today"
        />
        <Tile
          metric="running"
          label="Running"
          value={fmt(a.running)}
          loading={activity.isFetching}
          hint="in progress"
        />
        <Tile
          metric="queued"
          label="Queued"
          value={fmt(a.queued)}
          loading={activity.isFetching}
          hint="pending pickup"
        />
        <Tile
          metric="standing_red"
          label="Standing red"
          value={fmt(a.standing_red)}
          loading={activity.isFetching}
          hint="repos failing latest run"
        />
        <Tile
          metric="flake_quarantine"
          label="Flake quarantine"
          value={fmt(a.flake_quarantine)}
          loading={activity.isFetching}
          hint="quarantined tests"
        />
        <Tile
          metric="inbox_unassigned"
          label="Inbox backlog"
          value={fmt(inb.unassigned)}
          loading={inbox.isFetching}
          hint={`${inb.total ?? 0} synced`}
        />
      </div>
    </SectionCard>
  );
}
