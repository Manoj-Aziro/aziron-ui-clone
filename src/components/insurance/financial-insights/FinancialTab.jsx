import { DollarSign, Users, BarChart2 } from 'lucide-react';
import { useFinancialData } from './hooks/useFinancialData';
import { StatCard } from './StatCard';

/**
 * Financial insights tab component displaying insurance cost metrics,
 * department-wise analysis, and trend charts.
 */
export default function FinancialTab() {
  const {
    totalLiability,
    totalEnrolled,
    totalEmployees,
    avgCostPerEmp,
    utilizationPct,
    liabilityChangePct,
  } = useFinancialData();

  return (
    <div className="space-y-5">
      {/* Key financial stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          icon={DollarSign}
          iconBg="bg-primary/10"
          iconColor="text-primary"
          label="Total Estimated Liability"
          value={totalLiability}
          format="currency"
          changePct={liabilityChangePct}
        />
        <StatCard
          icon={Users}
          iconBg="bg-success/10"
          iconColor="text-success"
          label="Avg Cost per Employee"
          value={avgCostPerEmp}
          format="currency"
          subtext={`${totalEnrolled} enrolled of ${totalEmployees} total`}
        />
        <StatCard
          icon={BarChart2}
          iconBg="bg-accent"
          iconColor="text-accent-foreground"
          label="Insurance Utilization"
          value={utilizationPct}
          format="percent"
          subtext={`${totalEnrolled} out of ${totalEmployees} employees`}
        />
      </div>
    </div>
  );
}
