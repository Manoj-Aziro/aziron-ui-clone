import EnrollmentMetrics from '@/components/insurance/overview/EnrollmentMetrics';
import EnrollmentRecords from '@/components/insurance/overview/EnrollmentRecords/index.jsx';
import OverallEnrollProgress from '@/components/insurance/overview/OverallEnrollProgress';
import ProcessingMetrics from '@/components/insurance/overview/ProcessingMetrics';

export default function Overview() {
  return (
    <div className="flex flex-col gap-4">
      <EnrollmentMetrics />
      <ProcessingMetrics />
      <OverallEnrollProgress />
      <EnrollmentRecords />
    </div>
  );
}
