import PropTypes from 'prop-types';

export const toolCategoryPropType = PropTypes.shape({
  category: PropTypes.string.isRequired,
  categoryLabel: PropTypes.string.isRequired,
  tools: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      description: PropTypes.string,
    })
  ).isRequired,
});

export const databaseOptionPropType = PropTypes.shape({
  id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
});

export const messagePropType = PropTypes.shape({
  id: PropTypes.string,
  role: PropTypes.oneOf(['user', 'assistant', 'stream-event']).isRequired,
  content: PropTypes.string.isRequired,
  error: PropTypes.bool,
  aborted: PropTypes.bool,
  metadata: PropTypes.object,
  fileAttachments: PropTypes.arrayOf(PropTypes.object),
});

export const conversationPropType = PropTypes.shape({
  id: PropTypes.string,
  messages: PropTypes.arrayOf(messagePropType).isRequired,
  status: PropTypes.string,
});
