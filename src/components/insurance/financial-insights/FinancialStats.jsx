import PropTypes from 'prop-types';
import { DollarSign, Users, BarChart2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { fmtCurrency } from '../common/utils';

const LOADING_STAT_CARD_KEYS = ['total-premium', 'average-premium', 'enrollment-rate'];

export function FinancialStats({
  totalPremium,
  avgCostPerEmp,
  utilizationPct,
  totalEnrolled,
  totalEmployees,
  isLoading,
}) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {LOADING_STAT_CARD_KEYS.map((key) => (
          <div
            key={key}
            className="bg-card border border-border rounded-xl p-5 flex items-start gap-3"
          >
            <Skeleton className="size-10 rounded-xl bg-secondary flex-shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-24 bg-secondary" />
              <Skeleton className="h-8 w-20 bg-secondary" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="bg-card border border-border rounded-xl p-5 flex items-start gap-3">
        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <DollarSign size={18} className="text-primary" />
        </div>

        <div>
          <p className="text-xs text-muted-foreground font-medium mb-1">Total Premium</p>
          <p className="text-2xl font-bold text-foreground">
            {fmtCurrency(totalPremium, { exact: true })}
          </p>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 flex items-start gap-3">
        <div className="size-10 rounded-xl bg-success/10 flex items-center justify-center flex-shrink-0">
          <Users size={18} className="text-success" />
        </div>

        <div>
          <p className="text-xs text-muted-foreground font-medium mb-1">
            Average premium per enrolled employee
          </p>
          <p className="text-2xl font-bold text-foreground">
            {fmtCurrency(avgCostPerEmp, { exact: true })}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {totalEnrolled} of {totalEmployees} employees enrolled
          </p>
        </div>
      </div>
      <div className="bg-card border border-border rounded-xl p-5 flex items-start gap-3">
        <div className="size-10 rounded-xl bg-accent flex items-center justify-center flex-shrink-0">
          <BarChart2 size={18} className="text-primary" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-medium mb-1">Enrollment rate</p>
          <p className="text-2xl font-bold text-foreground">{utilizationPct}%</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {totalEnrolled} of {totalEmployees} employees enrolled
          </p>
        </div>
      </div>
    </div>
  );
}

FinancialStats.propTypes = {
  totalPremium: PropTypes.number,
  avgCostPerEmp: PropTypes.number,
  utilizationPct: PropTypes.number,
  totalEnrolled: PropTypes.number,
  totalEmployees: PropTypes.number,
  isLoading: PropTypes.bool,
};
