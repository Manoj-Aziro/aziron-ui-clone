import { useOutletContext } from 'react-router-dom';
import FinancialTab from '@/components/insurance/financial-insights';

export default function FinancialInsights() {
  const { filterMode, activeBatch, fromDate, toDate } = useOutletContext();

  return (
    <FinancialTab
      filterMode={filterMode}
      activeBatch={activeBatch}
      fromDate={fromDate}
      toDate={toDate}
    />
  );
}
