import { CostTrendChart } from '@/components/insurance/financial-insights/CostTrendChart';
import { DepartmentBreakdownTable } from '@/components/insurance/financial-insights/DepartmentBreakdownTable';
import { DepartmentCostChart } from '@/components/insurance/financial-insights/DepartmentCostChart';
import FinancialTab from '@/components/insurance/financial-insights/FinancialTab';
import { useFinancialData } from '@/components/insurance/financial-insights/hooks/useFinancialData';

export default function FinancialInsights() {
  const { chartData, cycleTrend, departmentData } = useFinancialData();

  return (
    <div className="space-y-6">
      <FinancialTab />

      <DepartmentCostChart data={chartData} />

      <CostTrendChart data={cycleTrend} />

      <DepartmentBreakdownTable data={departmentData} />
    </div>
  );
}
