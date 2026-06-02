import PropTypes from 'prop-types';

export default function AgentLeftPanel({ agent }) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <p className="text-muted-foreground text-sm">{agent?.name} panel — coming soon</p>
    </div>
  );
}

AgentLeftPanel.propTypes = {
  agent: PropTypes.object,
};
