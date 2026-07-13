import PropTypes from 'prop-types';

export default function DependentDonutLegend({ data, total }) {
  if (data.length === 0) return null;

  return (
    <div className="flex-1 space-y-3">
      {data.map((d) => (
        <div key={d.name} className="space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="size-2.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: d.color }}
              />
              <span className="text-xs font-medium text-foreground">{d.name}</span>
            </div>
            <span className="text-sm font-bold" style={{ color: d.color }}>
              {d.value}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${total > 0 ? (d.value / total) * 100 : 0}%`,
                backgroundColor: d.color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

DependentDonutLegend.propTypes = {
  data: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string,
      value: PropTypes.number,
      color: PropTypes.string,
    })
  ).isRequired,
  total: PropTypes.number.isRequired,
};
