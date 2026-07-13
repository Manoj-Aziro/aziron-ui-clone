import AgentMessageItem from './AgentMessageItem';
import FlowNodeResultItem from './FlowNodeResultItem';
import FlowNotificationItem from './FlowNotificationItem';
import FlowProgressItem from './FlowProgressItem';
import StreamEventItem from './StreamEventItem';
import UserMessageItem from './UserMessageItem';

export const defaultChatEventRenderers = {
  user: (props) => <UserMessageItem {...props} />,
  agent: (props) => <AgentMessageItem {...props} />,
  thinking: (props) => <StreamEventItem {...props} />,
  agent_thinking: (props) => <StreamEventItem {...props} />,
  tool_execution_start: (props) => <StreamEventItem {...props} />,
  tool_execution_complete: (props) => <StreamEventItem {...props} />,
  vector_search_start: (props) => <StreamEventItem {...props} />,
  vector_search_progress: (props) => <StreamEventItem {...props} />,
  vector_search_complete: (props) => <StreamEventItem {...props} />,
  'flow-progress': (props) => <FlowProgressItem {...props} />,
  'flow-notification': (props) => <FlowNotificationItem {...props} />,
  'flow-node-result': (props) => <FlowNodeResultItem {...props} />,
};
