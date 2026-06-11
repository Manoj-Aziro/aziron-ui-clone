import { useState } from 'react';
import { Card, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { OVERVIEW_STATUS_META } from '../../common/data';
import { SearchBar } from './SearchBar';
import { EmployeeTable } from './EmployeeTable';
import { TablePagination } from './TablePagination';
import { useEmployeeTable } from './useEmployeeTable';
import { getEmptyMessage, getSubtitle } from './utils';
import { normalizeBatchMonth } from '../api-batch-summary';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

const backendStatus = 'submitted';

export default function EmpBreakDownTable({
  employees = [],
  filterMode,
  batchEnrollmentClosed,
  statusFilter,
  batch,
  fromDate,
  toDate,
  onClearStatusFilter,
  employeeDependents,
  isLoading,
}) {
  const {
    search,
    handleSearchChange,
    currentPage,
    totalPages,
    totalItems,
    table,
    setPage,
    hasData,
  } = useEmployeeTable({
    employees,
    filterMode,
    batchEnrollmentClosed,
    statusFilter,
    employeeDependents,
  });

  const statusFilterLabel = statusFilter
    ? (OVERVIEW_STATUS_META[statusFilter]?.label ?? statusFilter)
    : null;

  const subtitle = getSubtitle({ filterMode, batch, fromDate, toDate, statusFilterLabel });

  const emptyMessage = getEmptyMessage({ search, employees, statusFilter, filterMode });

  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    if (!batch?.batchName || !batch?.batchMonth) return;

    try {
      setIsDownloading(true);
      const normalizedMonth = normalizeBatchMonth(batch.batchMonth);
      const url = API_ENDPOINTS.GMI.ADMIN_BATCH_REPORT(
        batch.batchName,
        normalizedMonth,
        backendStatus
      );
      const response = await apiClient.get(url, { responseType: 'blob' });

      const blob = new Blob([response.data]);
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;

      const contentDisposition = response.headers?.['content-disposition'];
      let filename = `coverage-report-${batch.batchName}-${batch.batchMonth}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (match && match[1]) {
          filename = match[1].replace(/['"]/g, '');
        }
      }
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('[EmpBreakDownTable] Download failed:', error);
      toast.error('Failed to download the report. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const canDownload = filterMode === 'batch' && batch?.batchName && batch?.batchMonth;

  if (isLoading) {
    return (
      <Card hoverable={false} className="overflow-hidden p-0 shadow-none">
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 border-b border-border">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40 bg-secondary" />
            <Skeleton className="h-3 w-56 bg-secondary" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg bg-secondary" />
            <Skeleton className="h-8 w-32 rounded-lg bg-secondary" />
          </div>
        </CardHeader>
        <div className="p-0">
          <table className="w-full">
            <thead>
              <tr className="bg-muted/30">
                {Array.from({ length: 8 }).map((_, i) => (
                  <th key={i} className="py-2.5 px-4 text-left">
                    <Skeleton className="h-3 w-16 bg-secondary" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <Skeleton className="size-8 rounded-full bg-secondary" />
                      <div className="space-y-1">
                        <Skeleton className="h-3 w-24 bg-secondary" />
                        <Skeleton className="h-2.5 w-16 bg-secondary" />
                      </div>
                    </div>
                  </td>
                  {Array.from({ length: 7 }).map((__, j) => (
                    <td key={j} className="py-3 px-4">
                      <Skeleton className="h-3 w-10 bg-secondary" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-border">
          <Skeleton className="h-3 w-32 bg-secondary" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-md bg-secondary" />
            <Skeleton className="h-3 w-16 bg-secondary" />
            <Skeleton className="h-8 w-8 rounded-md bg-secondary" />
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card hoverable={false} className="overflow-hidden p-0 shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 border-b border-border">
        <div>
          <p className="text-sm font-semibold text-foreground">Enrollments</p>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <SearchBar
            value={search}
            onChange={handleSearchChange}
            showClearButton={statusFilterLabel && onClearStatusFilter}
            onClear={onClearStatusFilter}
          />

          {canDownload && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownload}
              disabled={isDownloading}
              className="h-8 gap-1.5"
            >
              <Download size={14} />
              {isDownloading ? 'Downloading…' : 'Download'}
            </Button>
          )}
        </div>
      </CardHeader>

      <EmployeeTable table={table} hasData={hasData} emptyMessage={emptyMessage} />

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
      />
    </Card>
  );
}
