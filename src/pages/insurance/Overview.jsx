import { useOutletContext } from 'react-router-dom';
import OverviewComp from '@/components/insurance/overview';

export default function Overview() {
  const { filterMode, activeBatch, fromDate, toDate } = useOutletContext();

  return (
    <div className="flex flex-col gap-4">
      <OverviewComp
        filterMode={filterMode}
        activeBatch={activeBatch}
        fromDate={fromDate}
        toDate={toDate}
      />
    </div>
  );
}
