import { useMemo } from 'react';

import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { buildAccordionSteps } from '@/components/pulse/PulseTimeline';
import { VITAL_EVENTS_GROUPS } from '@/constants';

// Presentational: renders ONE flow stage's FusionX conversation from the events the page already
// holds (StageEventsLoader fetches/streams them). Reuses the session timeline's accordion so the
// nested per-stage view (architect/rca/coder/qa/reviewer) reads identically to a session page.
// `status` is the stage/run's REAL terminal status — without it a failed stage's last step would
// render with a green completed marker, contradicting its Failed badge.
export default function PulseStageConversation({ events = [], active = false, status = '' }) {
  const resolvedStatus = active ? 'running' : String(status || 'completed').toLowerCase();
  const steps = useMemo(
    () => buildAccordionSteps(events, active, resolvedStatus),
    [events, active, resolvedStatus]
  );

  if (!events.length) {
    return (
      <div className="py-2 text-xs text-muted-foreground">
        {active ? 'Working…' : 'No activity recorded for this stage.'}
      </div>
    );
  }

  return (
    <ChatStatusAccordion
      steps={steps}
      eventType={VITAL_EVENTS_GROUPS.PULSE_TIMELINE}
      isStreaming={active}
      pulseStatus={resolvedStatus}
      defaultOpen
    />
  );
}
