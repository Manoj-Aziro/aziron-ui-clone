import PropTypes from 'prop-types';

import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { VITAL_EVENTS_GROUPS } from '@/constants';

export function FlowProgressItem({ message, isStreaming = false }) {
  const steps = Array.isArray(message?.metadata?.steps) ? message.metadata.steps : [];

  return (
    <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
      <div className="w-full mb-4">
        <ChatStatusAccordion
          steps={steps}
          eventType={VITAL_EVENTS_GROUPS.FLOW_PROGRESS}
          isStreaming={isStreaming}
          progress={message?.metadata?.progress || null}
          flowStatus={message?.metadata?.flowStatus || ''}
        />
      </div>
    </div>
  );
}

FlowProgressItem.propTypes = {
  message: PropTypes.object.isRequired,
  isStreaming: PropTypes.bool,
};

export default FlowProgressItem;
