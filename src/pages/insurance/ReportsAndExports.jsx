import SectionHeading from '@/components/insurance/common/SectionHeading';
import { ReportFilters } from '@/components/insurance/reports-and-export/ReportFilters';
import { ReportTypesGrid } from '@/components/insurance/reports-and-export/ReportTypesGrid';
import { ShareToFinance } from '@/components/insurance/reports-and-export/ShareToFinance';
import { useReportsTab } from '@/components/insurance/reports-and-export/useReportsTab';
import { FileDown } from 'lucide-react';

export default function ReportsAndExports() {
  const { filters, generating, handleGenerate, reportTypes, activeFilters } = useReportsTab();

  return (
    <div className="space-y-5">
      <ReportFilters
        dateFrom={filters.dateFrom}
        setDateFrom={filters.setDateFrom}
        dateTo={filters.dateTo}
        setDateTo={filters.setDateTo}
        deptFilter={filters.deptFilter}
        setDeptFilter={filters.setDeptFilter}
        statusFilter={filters.statusFilter}
        setStatus={filters.setStatus}
        category={filters.category}
        setCategory={filters.setCategory}
        activeFilters={activeFilters}
      />

      <div>
        <SectionHeading icon={FileDown} label="Available Reports" />

        <ReportTypesGrid
          reportTypes={reportTypes}
          generating={generating}
          onGenerate={handleGenerate}
        />
      </div>

      <ShareToFinance />
    </div>
  );
}
