import { Play } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DisabledButton,
  RunBackLink,
} from '@/components/pulse/test-control/PulseTestControlPrimitives';

export default function PulseTestControlHeader({ icon: Icon, run, subtitle, title, onStartRun }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <Icon className="h-5 w-5 text-muted-foreground" />
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        <RunBackLink run={run} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onStartRun}>
          <Play className="h-4 w-4" />
          Start run
        </Button>
        <DisabledButton title="Export/replay actions need artifact-backed test-run evidence.">
          Export
        </DisabledButton>
      </div>
    </div>
  );
}
