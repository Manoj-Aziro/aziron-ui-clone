import PropTypes from 'prop-types';

import FlowNodeResultCard from './FlowNodeResultCard';

export function FlowNodeResultItem({ message }) {
  return (
    <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
      <div className="w-full mb-4">
        <FlowNodeResultCard
          nodeOutput={message?.metadata?.nodeOutput}
          nodeName={message?.metadata?.nodeName}
          nodeType={message?.metadata?.nodeType}
          executionId={message?.metadata?.executionId}
        />
      </div>
    </div>
  );
}

FlowNodeResultItem.propTypes = {
  message: PropTypes.object.isRequired,
};

export default FlowNodeResultItem;
