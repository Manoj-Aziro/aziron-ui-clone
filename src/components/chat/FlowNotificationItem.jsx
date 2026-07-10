import PropTypes from 'prop-types';

import FlowNotificationCard from './FlowNotificationCard';

export function FlowNotificationItem({ message }) {
  return (
    <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
      <div className="w-full mb-2">
        <FlowNotificationCard message={message} />
      </div>
    </div>
  );
}

FlowNotificationItem.propTypes = {
  message: PropTypes.object.isRequired,
};

export default FlowNotificationItem;
