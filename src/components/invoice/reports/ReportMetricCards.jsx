import PropTypes from 'prop-types';

export function ReportMetricCards({ items }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">{item.label}</p>
          <p className="mt-2 text-3xl font-bold leading-tight break-words">{item.value}</p>
          {item.helperText ? (
            <p className="mt-1 text-xs text-muted-foreground">{item.helperText}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

ReportMetricCards.propTypes = {
  items: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      value: PropTypes.node.isRequired,
      helperText: PropTypes.string,
    })
  ).isRequired,
};
