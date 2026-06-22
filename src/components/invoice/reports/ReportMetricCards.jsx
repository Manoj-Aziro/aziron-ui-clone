import PropTypes from 'prop-types';

export function ReportMetricCards({ items }) {
  // Intelligent responsive columns based on item count
  const getGridCols = () => {
    if (items.length === 1) return 'repeat(1, 1fr)';
    if (items.length === 2) return 'repeat(2, 1fr)';
    if (items.length === 3) return 'repeat(3, 1fr)';
    if (items.length >= 4) return 'repeat(auto-fit, minmax(240px, 1fr))'; // 4 cards fit on desktop
    return 'repeat(auto-fit, minmax(280px, 1fr))';
  };

  return (
    <div
      className="grid gap-4"
      style={{
        gridTemplateColumns: getGridCols(),
      }}
    >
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
