import { MonthlyRevenueMatrixReport } from '@/components/invoice/reports/MonthlyRevenueMatrixReport';

export default function PendingInvoiceReport() {
  return (
    <MonthlyRevenueMatrixReport
      mode="project"
      reportVariant="pending-invoices"
      title="Pending Invoice Report"
      description="Review month-wise outstanding amounts by project with customer and billing book filters across a selected month range"
    />
  );
}
