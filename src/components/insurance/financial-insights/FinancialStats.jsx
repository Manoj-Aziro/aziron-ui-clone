import { DollarSign, Users, BarChart2 } from 'lucide-react';
import { fmtCurrency } from '../common/utils';

export function FinancialStats({
  totalPremium,
  avgCostPerEmp,
  utilizationPct,
  totalEnrolled,
  totalEmployees,
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="bg-card border border-border rounded-xl p-5 flex items-start gap-3">
        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <DollarSign size={18} className="text-primary" />
        </div>

        <div>
          <p className="text-xs text-muted-foreground font-medium mb-1">Total Premium</p>
          <p className="text-2xl font-bold text-foreground">{fmtCurrency(totalPremium)}</p>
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
          <p className="text-2xl font-bold text-foreground">{fmtCurrency(avgCostPerEmp)}</p>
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
