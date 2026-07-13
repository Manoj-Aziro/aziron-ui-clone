import PropTypes from 'prop-types';

import { DEP_COLORS } from '../common/data';
import { Skeleton } from '@/components/ui/skeleton';
import { fmtCurrencyFull } from './utils';

const LOADING_ROW_KEYS = [
  'dependent-loading-1',
  'dependent-loading-2',
  'dependent-loading-3',
  'dependent-loading-4',
  'dependent-loading-5',
];

const dependentCostRowPropType = PropTypes.shape({
  key: PropTypes.string,
  type: PropTypes.string,
  count: PropTypes.number,
  premium: PropTypes.number,
});

const dependentCostTotalsPropType = PropTypes.shape({
  type: PropTypes.string,
  count: PropTypes.number,
  premium: PropTypes.number,
});

export function DependentCostTable({ rows, totals, subtitle, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border space-y-2">
          <Skeleton className="h-4 w-40 bg-secondary" />
          <Skeleton className="h-3 w-56 bg-secondary" />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              {['Dependent type', 'Count', 'Premium'].map((h) => (
                <th
                  key={h}
                  className="px-5 py-3 text-xs font-semibold text-muted-foreground whitespace-nowrap text-left"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LOADING_ROW_KEYS.map((rowKey) => (
              <tr key={rowKey} className="border-b border-border">
                <td className="px-5 py-3">
                  <Skeleton className="h-3 w-24 bg-secondary" />
                </td>
                <td className="px-5 py-3 text-right">
                  <Skeleton className="h-3 w-8 bg-secondary ml-auto" />
                </td>
                <td className="px-5 py-3 text-right">
                  <Skeleton className="h-3 w-16 bg-secondary ml-auto" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-border">
        <p className="text-sm font-semibold text-foreground">Premium by dependent type</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {subtitle} · Split across enrolled employees
        </p>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/30">
            {['Dependent type', 'Count', 'Premium'].map((h, i) => (
              <th
                key={h}
                className={`px-5 py-3 text-xs font-semibold text-muted-foreground whitespace-nowrap ${
                  i > 0 ? 'text-right' : 'text-left'
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className="border-b border-border hover:bg-muted/30 transition-colors"
            >
              <td className="px-5 py-3">
                <div className="flex items-center gap-2">
                  <span
                    className="size-2 rounded-sm flex-shrink-0"
                    style={{
                      backgroundColor: DEP_COLORS[row.key] ?? 'var(--muted-foreground)',
                    }}
                  />
                  <span className="text-[13px] font-semibold text-foreground">{row.type}</span>
                </div>
              </td>
              <td className="px-5 py-3 text-right">
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  {row.count}
                </span>
              </td>
              <td className="px-5 py-3 text-right">
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  {row.premium > 0 ? fmtCurrencyFull(row.premium) : '—'}
                </span>
              </td>
            </tr>
          ))}
          <tr className="bg-muted/20">
            <td className="px-5 py-3 text-[13px] font-semibold text-foreground">{totals.type}</td>
            <td className="px-5 py-3 text-right text-xs font-semibold text-foreground tabular-nums">
              {totals.count}
            </td>
            <td className="px-5 py-3 text-right text-xs font-semibold text-foreground tabular-nums">
              {totals.premium > 0 ? fmtCurrencyFull(totals.premium) : '—'}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

DependentCostTable.propTypes = {
  rows: PropTypes.arrayOf(dependentCostRowPropType),
  totals: dependentCostTotalsPropType,
  subtitle: PropTypes.string,
  isLoading: PropTypes.bool,
};
