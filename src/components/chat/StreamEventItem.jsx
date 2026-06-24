import PropTypes from 'prop-types';
import { memo } from 'react';

import { cn } from '@/lib/utils';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { VITAL_EVENTS_GROUPS } from '@/constants';

const resolveEventGroup = (eventType) => {
  if (eventType === 'thinking' || eventType === 'agent_thinking') {
    return VITAL_EVENTS_GROUPS.REASONING;
  }
  if (eventType === 'tool_execution_start' || eventType === 'tool_execution_complete') {
    return VITAL_EVENTS_GROUPS.TOOL_CALL;
  }
  return VITAL_EVENTS_GROUPS.AGENT_ANSWER;
};

export const StreamEventItem = memo(function StreamEventItem({
  message,
  isStreaming = false,
  approvalControls = null,
  onFlowStepOpen = null,
}) {
  const eventType = message?.metadata?.eventType || '';
  const groupType = resolveEventGroup(eventType);

  const step = {
    id: message?.id || `stream-event-${Date.now()}`,
    content: message?.data || '',
    timestamp: message?.metadata?.timestamp,
    ...(message?.metadata?.tool_name && { toolName: message.metadata.tool_name }),
  };

  return (
    <div
      className={cn(
        'flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out'
      )}
    >
      <div className="w-full max-w-full">
        <ChatStatusAccordion
          steps={[step]}
          eventType={groupType}
          isStreaming={isStreaming}
          onFlowStepOpen={onFlowStepOpen}
          approvalControls={approvalControls}
        />
      </div>
    </div>
  );
});

StreamEventItem.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.string,
    sender: PropTypes.oneOf(['user', 'agent']),
    data: PropTypes.string,
    metadata: PropTypes.object,
    model: PropTypes.string,
  }).isRequired,
  isStreaming: PropTypes.bool,
  approvalControls: PropTypes.shape({
    awaitingApproval: PropTypes.object,
    disabled: PropTypes.bool,
    onApprove: PropTypes.func,
    onReject: PropTypes.func,
  }),
  onFlowStepOpen: PropTypes.func,
};

export default StreamEventItem;
