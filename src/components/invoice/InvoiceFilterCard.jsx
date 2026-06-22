import PropTypes from 'prop-types';

export function InvoiceFilterCard({ visible = true, children, actions = null, className = '' }) {
  if (!visible) {
    return null;
  }

  return (
    <div className={`rounded-lg border bg-card p-4 space-y-4 ${className}`.trim()}>
      {children}
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

InvoiceFilterCard.propTypes = {
  visible: PropTypes.bool,
  children: PropTypes.node.isRequired,
  actions: PropTypes.node,
  className: PropTypes.string,
};
