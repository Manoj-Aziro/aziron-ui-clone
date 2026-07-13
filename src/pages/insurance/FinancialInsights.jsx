import { useOutletContext } from 'react-router-dom';
import FinancialTab from '@/components/insurance/financial-insights';

export default function FinancialInsights() {
  const { filterMode, activeBatch, selectedMonth, fromDate, toDate } = useOutletContext();

  return (
    <FinancialTab
      filterMode={filterMode}
      activeBatch={activeBatch}
      selectedMonth={selectedMonth}
      fromDate={fromDate}
      toDate={toDate}
    />
  );
}
