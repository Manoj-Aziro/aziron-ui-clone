import {
  Box,
  Container,
  FileText,
  Flame,
  Footprints,
  Gauge,
  Hammer,
  Monitor,
  MousePointerClick,
  Radar,
  Route,
  Slack,
  Terminal,
  Ticket,
  Users,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';

// SourceHealth — the live per-source ingest panel from the prototype Overview.
// Renders each telemetry source with its icon tile, event count and last-seen age,
// and a "receiving" state. SOURCE_META mirrors the prototype's SRC map (names +
// icons) so the two views stay visually identical; unknown sources fall back.

const SOURCE_META = {
  cloudwatch: { name: 'CloudWatch', icon: Gauge },
  cloudtrail: { name: 'CloudTrail', icon: Footprints },
  prometheus: { name: 'Prometheus', icon: Flame },
  grafana: { name: 'Grafana', icon: Monitor },
  fluentbit: { name: 'FluentBit', icon: FileText },
  eks: { name: 'EKS', icon: Container },
  eventbridge: { name: 'EventBridge', icon: Route },
  jenkins: { name: 'Jenkins', icon: Hammer },
  eventexplorer: { name: 'Event Explorer', icon: Radar },
  slack: { name: 'Slack', icon: Slack },
  teams: { name: 'Teams', icon: Users },
  jira: { name: 'Jira', icon: Ticket },
  api: { name: 'API', icon: Terminal },
  ui: { name: 'UI', icon: MousePointerClick },
};

function sourceMeta(key) {
  return SOURCE_META[key] || { name: key, icon: Box };
}

export default function SourceHealth({ sources }) {
  const entries = Object.entries(sources || {});

  if (!entries.length) {
    return (
      <div className="px-4 py-6 text-sm text-muted-foreground">
        No events received yet. Run a scenario or the simulator CLI.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {entries.map(([key, value]) => {
        const meta = sourceMeta(key);
        const Icon = meta.icon;
        return (
          <li key={key} className="flex items-center gap-3 px-4 py-3">
            <span
              className={cn(
                'grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground'
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-foreground">{meta.name}</div>
              <div className="font-mono text-[10.5px] text-muted-foreground">
                {value.count} events · last {ago(value.last_seen)}
              </div>
            </div>
            <span className="text-[10.5px] font-semibold text-success">receiving</span>
          </li>
        );
      })}
    </ul>
  );
}
