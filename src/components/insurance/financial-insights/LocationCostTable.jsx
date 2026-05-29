import { Building2, TrendingUp, TrendingDown } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { fmtCurrency } from '../common/utils';

export function LocationCostTable({ rows, showWarning, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border space-y-2">
          <Skeleton className="h-4 w-32 bg-secondary" />
          <Skeleton className="h-3 w-48 bg-secondary" />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              {[
                'Location',
                'Employees',
                'Enrolled',
                'Enrollment rate',
                'Premium',
                'Change vs prior period',
                'Avg premium per enrolled',
              ].map((h) => (
                <th
                  key={h}
                  className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <tr key={i} className="border-b border-border">
                <td className="px-5 py-3">
                  <Skeleton className="h-3 w-24 bg-secondary" />
                </td>
                {Array.from({ length: 6 }).map((__, j) => (
                  <td key={j} className="px-5 py-3">
                    <Skeleton className="h-3 w-12 bg-secondary" />
                  </td>
                ))}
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
        <p className="text-sm font-semibold text-foreground">Premium by location</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Headcount, enrollment, and premium
        </p>
        {showWarning && (
          <p className="text-[11px] text-warning mt-1">
            No employees match your filter. Showing company-wide baseline data.
          </p>
        )}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            {[
              'Location',
              'Employees',
              'Enrolled',
              'Enrollment rate',
              'Premium',
              'Change vs prior period',
              'Avg premium per enrolled',
            ].map((h) => (
              <th
                key={h}
                className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const delta = d.cost - d.prev;
            const deltaPct = d.prev ? Math.round((delta / d.prev) * 100) : null;
            const enrollmentRate = d.employees ? Math.round((d.enrolled / d.employees) * 100) : 0;
            const avgPremium = d.enrolled ? Math.round(d.cost / d.enrolled) : null;
            return (
              <tr
                key={d.location}
                className="border-b border-border hover:bg-muted transition-colors"
              >
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <Building2 size={13} className="text-muted-foreground" />
                    <span className="text-[13px] font-semibold text-foreground">{d.location}</span>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <span className="text-xs text-muted-foreground">{d.employees}</span>
                </td>
                <td className="px-5 py-3">
                  <span className="text-xs text-muted-foreground">{d.enrolled}</span>
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1.5 rounded-full bg-border">
                      <div
                        className="h-1.5 rounded-full bg-primary"
                        style={{
                          width: `${enrollmentRate}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {enrollmentRate}%
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <span className="text-xs font-semibold text-foreground">
                    {fmtCurrency(d.cost)}
                  </span>
                </td>
                <td className="px-5 py-3">
                  {deltaPct !== null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${delta >= 0 ? 'text-success' : 'text-destructive'}`}
                    >
                      {delta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {delta >= 0 ? '+' : ''}
                      {deltaPct}%
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-5 py-3">
                  <span className="text-xs text-muted-foreground">
                    {avgPremium !== null ? fmtCurrency(avgPremium) : '—'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
