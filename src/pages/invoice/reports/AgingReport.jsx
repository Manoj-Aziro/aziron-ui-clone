import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';
import { Filter } from 'lucide-react';
import { toast } from 'sonner';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';

import { fetchAgingReport, setAgingPagination, setAgingPage } from '@/redux/slices/reportSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { useCurrencyPreference } from '@/hooks/useCurrencyPreference';
import { CurrencySelector } from '@/components/invoice/CurrencySelector';
import { formatCurrency } from '@/services/invoiceApiService';
import { parseDecimalInputOrZero } from '@/lib/decimalInput';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTablePagination } from '@/components/ui/pagination';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import CsvExportButton from '@/components/ui/CSVExportButton';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';

const columnHelper = createColumnHelper();
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };

const agingBucketPropType = PropTypes.shape({
  bucket: PropTypes.string,
  count: PropTypes.number,
  total_amount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
});

const agingInvoicePropType = PropTypes.shape({
  invoice_number: PropTypes.string,
  customer_name: PropTypes.string,
  invoice_date: PropTypes.string,
  due_date: PropTypes.string,
  total_amount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  outstanding: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  overdue_days: PropTypes.number,
  aging_bucket: PropTypes.string,
});

const agingReportDataPropType = PropTypes.shape({
  currency: PropTypes.string,
  total_invoices: PropTypes.number,
  total_outstanding: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  buckets: PropTypes.arrayOf(agingBucketPropType),
  invoices: PropTypes.arrayOf(agingInvoicePropType),
});

const paginationPropType = PropTypes.shape({
  page: PropTypes.number,
  limit: PropTypes.number,
  total: PropTypes.number,
  totalPages: PropTypes.number,
});

const renderInvoiceNumberCell = (info) => <span className="font-medium">{info.getValue()}</span>;
const renderCustomerCell = (info) => info.getValue();
const renderInvoiceDateCell = (info) => new Date(info.getValue()).toLocaleDateString('en-IN');
const renderDueDateCell = (info) => new Date(info.getValue()).toLocaleDateString('en-IN');

const getAgingBucketClassName = (bucket) => {
  if (bucket.includes('90+')) {
    return 'bg-red-100 text-red-800';
  }

  if (bucket.includes('61-90')) {
    return 'bg-orange-100 text-orange-800';
  }

  if (bucket.includes('31-60')) {
    return 'bg-yellow-100 text-yellow-800';
  }

  return 'bg-green-100 text-green-800';
};

const buildDetailColumns = (t, reportCurrency) => [
  columnHelper.accessor('invoice_number', {
    header: t('aging.detail.invoiceNumber'),
    cell: renderInvoiceNumberCell,
  }),
  columnHelper.accessor('customer_name', {
    header: t('aging.detail.customer'),
    cell: renderCustomerCell,
  }),
  columnHelper.accessor('invoice_date', {
    header: t('aging.detail.invoiceDate'),
    cell: renderInvoiceDateCell,
  }),
  columnHelper.accessor('due_date', {
    header: t('aging.detail.dueDate'),
    cell: renderDueDateCell,
  }),
  columnHelper.accessor('total_amount', {
    header: t('aging.detail.totalAmount', { currency: reportCurrency }),
    cell: (info) => (
      <span className="text-right block">
        {formatCurrency(info.getValue() || 0, reportCurrency)}
      </span>
    ),
  }),
  columnHelper.accessor('outstanding', {
    header: t('aging.detail.outstanding', { currency: reportCurrency }),
    cell: (info) => (
      <span className="text-right font-semibold block">
        {formatCurrency(info.getValue() || 0, reportCurrency)}
      </span>
    ),
  }),
  columnHelper.accessor('overdue_days', {
    header: t('aging.detail.overdueDays'),
    cell: (info) => {
      const days = info.getValue();
      return (
        <span className={`text-right block ${days > 0 ? 'text-red-600 font-semibold' : ''}`}>
          {days}
        </span>
      );
    },
  }),
  columnHelper.accessor('aging_bucket', {
    header: t('aging.detail.agingBucket'),
    cell: (info) => {
      const bucket = info.getValue();
      return (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getAgingBucketClassName(bucket)}`}
        >
          {bucket}
        </span>
      );
    },
  }),
];

export default function AgingReport() {
  const dispatch = useDispatch();
  const { t } = useTranslation('invoice-reports');
  const hasLoadedInitialReport = useRef(false);
  const [viewMode, setViewMode] = useState('summary');
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sorting, setSorting] = useState([]);
  const [selectedCurrency, setSelectedCurrency] = useCurrencyPreference('USD');
  const [filters, setFilters] = useState({
    currency: selectedCurrency,
    customer_id: '',
    date_from: '',
    date_to: '',
    include_details: false,
  });

  const { allCustomers } = useSelector((state) => state.customer);
  const { agingPagination } = useSelector((state) => state.report);

  useEffect(() => {
    if (!allCustomers?.length) {
      dispatch(fetchAllCustomers());
    }
  }, [dispatch, allCustomers]);

  const fetchReportData = useCallback(
    async (activeFilters, activeViewMode, activePagination) => {
      setLoading(true);
      try {
        const params = { currency: activeFilters.currency || selectedCurrency || 'USD' };
        if (activeFilters.customer_id) params.customer_id = activeFilters.customer_id;
        if (activeFilters.date_from) params.date_from = activeFilters.date_from;
        if (activeFilters.date_to) params.date_to = activeFilters.date_to;
        if (activeViewMode === 'detail') {
          params.include_details = 'true';
          params.page = activePagination.page;
          params.limit = activePagination.limit;
        }

        const response = await dispatch(fetchAgingReport(params)).unwrap();
        setReportData(response.data);
      } catch (err) {
        toast.error('Failed to fetch aging report');
        console.error(err);
      } finally {
        setLoading(false);
      }
    },
    [dispatch, selectedCurrency]
  );

  useEffect(() => {
    if (hasLoadedInitialReport.current) {
      return;
    }

    hasLoadedInitialReport.current = true;
    fetchReportData(filters, viewMode, agingPagination);
  }, [agingPagination, fetchReportData, filters, viewMode]);

  const handleApplyFilters = () => {
    const nextPagination =
      viewMode === 'detail' ? { ...agingPagination, page: 1 } : agingPagination;
    dispatch(setAgingPage(1)); // Reset to first page on filter change
    fetchReportData(filters, viewMode, nextPagination);
  };

  const csvData = useMemo(() => {
    if (!reportData) return [];

    // Export based on current view mode
    if (viewMode === 'summary' && reportData.buckets && reportData.buckets.length > 0) {
      return reportData.buckets.map((bucket) => ({
        'Aging Bucket': bucket.bucket || '',
        'Invoice Count': bucket.count || 0,
        'Total Amount': parseDecimalInputOrZero(
          bucket.total_amount ?? 0,
          MONEY_INPUT_OPTIONS
        ).toFixed(2),
        Currency: reportData.currency || 'USD',
        'As Of Date': reportData.as_of_date
          ? new Date(reportData.as_of_date).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            })
          : '',
      }));
    }

    if (viewMode === 'detail' && reportData.invoices && reportData.invoices.length > 0) {
      return reportData.invoices.map((invoice) => ({
        'Invoice Number': invoice.invoice_number || '',
        Customer: invoice.customer_name || '',
        'Invoice Date': invoice.invoice_date
          ? new Date(invoice.invoice_date).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            })
          : '',
        'Due Date': invoice.due_date
          ? new Date(invoice.due_date).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            })
          : '',
        'Total Amount': parseDecimalInputOrZero(
          invoice.total_amount ?? 0,
          MONEY_INPUT_OPTIONS
        ).toFixed(2),
        'Outstanding Amount': parseDecimalInputOrZero(
          invoice.outstanding ?? 0,
          MONEY_INPUT_OPTIONS
        ).toFixed(2),
        'Overdue Days': invoice.overdue_days || 0,
        'Aging Bucket': invoice.aging_bucket || '',
        Currency: reportData.currency || 'USD',
      }));
    }

    return [];
  }, [reportData, viewMode]);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('aging.title')}
        description={t('aging.description')}
        backHref="/invoice-reports"
        backLabel="Back to Reports"
        actions={
          <div className="flex items-center gap-2">
            <CurrencySelector
              value={filters.currency}
              onChange={(value) => {
                setSelectedCurrency(value);
                const nextFilters = { ...filters, currency: value };
                setFilters(nextFilters);
                fetchReportData(nextFilters, viewMode, agingPagination);
              }}
            />
            <CsvExportButton
              data={csvData}
              filename="aging_report.csv"
              currency={reportData?.currency || selectedCurrency}
            />
          </div>
        }
      />

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('aging.filtersTitle')}</CardTitle>
          <CardDescription>{t('aging.filtersDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t('aging.customer')}</label>
              <EntitySearchSelect
                value={filters.customer_id}
                onValueChange={(value) =>
                  setFilters((current) => ({ ...current, customer_id: value }))
                }
                placeholder={t('aging.allCustomers')}
                searchPlaceholder={t('aging.searchCustomer')}
                emptyText={t('aging.noCustomersFound')}
                options={[
                  { value: '', label: t('aging.allCustomers') },
                  ...allCustomers.map((customer) => ({
                    value: customer.id,
                    label: customer.name,
                  })),
                ]}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t('aging.fromDate')}</label>
              <Input
                type="date"
                value={filters.date_from}
                onChange={(e) =>
                  setFilters((current) => ({ ...current, date_from: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t('aging.toDate')}</label>
              <Input
                type="date"
                value={filters.date_to}
                onChange={(e) => setFilters((current) => ({ ...current, date_to: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex gap-2 mt-4">
            <Button onClick={handleApplyFilters}>
              <Filter className="h-4 w-4 mr-2" />
              {t('aging.applyFilters')}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                const nextFilters = {
                  currency: selectedCurrency,
                  customer_id: '',
                  date_from: '',
                  date_to: '',
                  include_details: false,
                };
                const nextPagination =
                  viewMode === 'detail' ? { ...agingPagination, page: 1 } : agingPagination;
                dispatch(setAgingPage(1));
                setFilters(nextFilters);
                fetchReportData(nextFilters, viewMode, nextPagination);
              }}
            >
              {t('aging.clearFilters')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Report Views */}
      <Tabs
        value={viewMode}
        onValueChange={(value) => {
          setViewMode(value);
          fetchReportData(filters, value, agingPagination);
        }}
      >
        <TabsList>
          <TabsTrigger value="summary">{t('aging.summaryView')}</TabsTrigger>
          <TabsTrigger value="detail">{t('aging.invoiceDetails')}</TabsTrigger>
        </TabsList>

        {/* Summary View */}
        <TabsContent value="summary">
          <SummaryView data={reportData} loading={loading} currency={selectedCurrency} t={t} />
        </TabsContent>

        {/* Detail View */}
        <TabsContent value="detail">
          <DetailView
            data={reportData}
            loading={loading}
            currency={selectedCurrency}
            sorting={sorting}
            setSorting={setSorting}
            pagination={agingPagination}
            t={t}
            setPagination={(updater) => {
              const newPagination =
                typeof updater === 'function'
                  ? updater({
                      pageIndex: agingPagination.page - 1,
                      pageSize: agingPagination.limit,
                    })
                  : updater;

              const nextPagination = {
                page: newPagination.pageIndex + 1,
                limit: newPagination.pageSize,
              };

              dispatch(setAgingPagination(nextPagination));
              fetchReportData(filters, 'detail', nextPagination);
            }}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}

// Summary View Component
function SummaryView({ data, loading, currency = 'USD', t }) {
  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data) {
    return (
      <Card>
        <CardContent className="text-center py-12 text-muted-foreground">
          {t('aging.noDataAvailable')}
        </CardContent>
      </Card>
    );
  }

  const reportCurrency = data.currency || currency;

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t('aging.totalInvoices')}</CardDescription>
            <CardTitle className="text-2xl">{data.total_invoices || 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {t('aging.totalOutstanding', { currency: reportCurrency })}
            </CardDescription>
            <CardTitle className="text-2xl">
              {formatCurrency(data.total_outstanding || 0, reportCurrency)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Aging Buckets Table */}
      <Card>
        <CardHeader>
          <CardTitle>{t('aging.agingAnalysis')}</CardTitle>
          <CardDescription>
            {t('aging.agingDescription', { currency: reportCurrency })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('aging.agingPeriod')}</TableHead>
                  <TableHead>{t('aging.invoiceCount')}</TableHead>
                  <TableHead className="text-right">
                    {t('aging.totalAmount', { currency: reportCurrency })}
                  </TableHead>
                  <TableHead>{t('aging.percentOfTotal')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.buckets && data.buckets.length > 0 ? (
                  data.buckets.map((bucket) => {
                    const percentage =
                      data.total_outstanding > 0
                        ? (((bucket.total_amount || 0) / data.total_outstanding) * 100).toFixed(1)
                        : 0;

                    return (
                      <TableRow key={bucket.bucket}>
                        <TableCell className="font-medium">{bucket.bucket}</TableCell>
                        <TableCell>{bucket.count}</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(bucket.total_amount || 0, reportCurrency)}
                        </TableCell>
                        <TableCell className="text-right">{percentage}%</TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      {t('aging.noAgingData')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Detail View Component
function DetailView({
  data,
  loading,
  currency = 'USD',
  sorting,
  setSorting,
  pagination,
  setPagination,
  t,
}) {
  const reportCurrency = data?.currency || currency;

  const columns = useMemo(() => buildDetailColumns(t, reportCurrency), [reportCurrency, t]);

  const table = useReactTable({
    data: data?.invoices || [],
    columns,
    rowCount: pagination.total,
    state: {
      sorting,
      pagination: {
        pageIndex: pagination.page - 1,
        pageSize: pagination.limit,
      },
    },
    pageCount: pagination.totalPages,
    manualPagination: true,
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data?.invoices?.length) {
    return (
      <Card>
        <CardContent className="text-center py-12 text-muted-foreground">
          {t('aging.detail.noData')}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('aging.detail.title')}</CardTitle>
        <CardDescription>{t('aging.detail.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DataTablePagination table={table} />
      </CardContent>
    </Card>
  );
}

SummaryView.propTypes = {
  data: agingReportDataPropType,
  loading: PropTypes.bool,
  currency: PropTypes.string,
  t: PropTypes.func,
};

DetailView.propTypes = {
  data: agingReportDataPropType,
  loading: PropTypes.bool,
  currency: PropTypes.string,
  sorting: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      desc: PropTypes.bool,
    })
  ),
  setSorting: PropTypes.func,
  pagination: paginationPropType,
  setPagination: PropTypes.func,
  t: PropTypes.func,
};
