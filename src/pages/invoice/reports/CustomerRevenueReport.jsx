import { MonthlyRevenueMatrixReport } from '@/components/invoice/reports/MonthlyRevenueMatrixReport';

export default function CustomerRevenueReport() {
  return (
    <MonthlyRevenueMatrixReport
      mode="customer"
      reportVariant="project-total-revenue"
      title="Customer Revenue Report"
      description="Review month-wise revenue by customer with billing book filters across a selected month range"
    />
  );
}
