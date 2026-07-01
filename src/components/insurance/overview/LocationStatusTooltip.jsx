import PropTypes from 'prop-types';
import { CHART, STATUS_STACK } from '../common/data';

function fmtCurrency(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export default function LocationStatusTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const total = row.total || 1;
  const enrolledPct = Math.round((row.completed / total) * 100);
  return (
    <div
      className="rounded-xl border border-border bg-card px-3 py-2.5 text-xs shadow-lg min-w-[168px]"
      style={{ borderColor: CHART.tooltipBorder }}
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="font-semibold text-foreground">{row.location}</p>
        <span className="text-[10px] font-bold text-muted-foreground tabular-nums">
          {row.total} total
        </span>
      </div>
      {['completed', 'pending', 'missed'].map((key) => {
        if (!row[key]) return null;
        const pct = Math.round((row[key] / total) * 100);
        return (
          <div key={key} className="flex items-center gap-2 mb-1">
            <span
              className="size-2 rounded-sm shrink-0"
              style={{ backgroundColor: STATUS_STACK[key].fill }}
            />
            <span className="flex-1 text-muted-foreground">{STATUS_STACK[key].label}</span>
            <span className="font-semibold text-foreground tabular-nums">{row[key]}</span>
            <span className="text-[10px] text-muted-foreground tabular-nums w-8 text-right">
              {pct}%
            </span>
          </div>
        );
      })}
      <div className="mt-2 pt-2 border-t border-border space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">Enrollment rate</span>
          <span className="font-semibold text-success">{enrolledPct}%</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">Estimated premium</span>
          <span className="font-semibold text-foreground">{fmtCurrency(row.cost)}</span>
        </div>
      </div>
    </div>
  );
}

LocationStatusTooltip.propTypes = {
  active: PropTypes.bool,
  payload: PropTypes.arrayOf(
    PropTypes.shape({
      payload: PropTypes.shape({
        location: PropTypes.string,
        total: PropTypes.number,
        completed: PropTypes.number,
        pending: PropTypes.number,
        missed: PropTypes.number,
        cost: PropTypes.number,
      }),
    })
  ),
};
