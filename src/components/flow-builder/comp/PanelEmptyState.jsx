import PropTypes from 'prop-types';

export const PanelEmptyState = ({ icon, title, description }) => (
  <div className="flex flex-col items-center justify-center gap-1.5 py-6 text-center">
    {icon}
    <span className="text-xs font-medium text-muted-foreground">{title}</span>
    <span className="text-sm text-muted-foreground/60">{description}</span>
  </div>
);

PanelEmptyState.propTypes = {
  icon: PropTypes.node.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
};
