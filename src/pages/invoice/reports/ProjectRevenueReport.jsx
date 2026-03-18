import { MonthlyRevenueMatrixReport } from '@/components/invoice/reports/MonthlyRevenueMatrixReport';

export default function ProjectRevenueReport() {
  return (
    <MonthlyRevenueMatrixReport
      mode="project"
      reportVariant="project-total-revenue"
      title="Project Revenue Report"
      description="Review month-wise revenue by project with customer and billing book filters across a selected month range"
    />
  );
}
