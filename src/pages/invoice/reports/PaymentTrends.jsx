import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import { fetchPaymentTrendsReport } from '@/redux/slices/reportSlice';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { ReportMetricCards } from '@/components/invoice/reports/ReportMetricCards';
import { useFilterState } from '@/hooks/useFilterState';

const columnHelper = createColumnHelper();
const INITIAL_PAYMENT_TRENDS_FILTERS = {
  date_from: '',
  date_to: '',
};

const getPaymentTrendRows = (paymentTrends) => {
  if (Array.isArray(paymentTrends?.data)) {
    return paymentTrends.data;
  }

  if (Array.isArray(paymentTrends)) {
    return paymentTrends;
  }

  return [];
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    const data = payload[0].payload;
    return (
      <div className="rounded-lg border bg-card p-3 shadow-md">
        <p className="font-medium mb-1">{label}</p>
        <p className="text-sm">
          <span className="text-muted-foreground">Amount: </span>
          <span className="font-medium">₹{data.total_amount.toLocaleString()}</span>
        </p>
        <p className="text-sm text-muted-foreground">{data.total_payments} payment(s)</p>
      </div>
    );
  }
  return null;
};

CustomTooltip.propTypes = {
  active: PropTypes.bool,
  label: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  payload: PropTypes.arrayOf(
    PropTypes.shape({
      payload: PropTypes.shape({
        total_amount: PropTypes.number.isRequired,
        total_payments: PropTypes.number.isRequired,
      }).isRequired,
    })
  ),
};

const renderPeriodCell = (info) => <span className="font-medium">{info.getValue()}</span>;

const renderPaymentCountCell = (info) => (
  <span className="text-center w-full block">{info.getValue()}</span>
);

const renderTotalAmountCell = (info) => <CurrencyDisplay amount={info.getValue()} currency="INR" />;

const renderAveragePaymentCell = ({ row }) => {
  const avg =
    row.original.total_payments > 0 ? row.original.total_amount / row.original.total_payments : 0;
  return <CurrencyDisplay amount={avg} currency="INR" />;
};

const createPaymentTrendColumns = (t) => [
  columnHelper.accessor('period', {
    header: t('paymentTrends.month'),
    cell: renderPeriodCell,
  }),
  columnHelper.accessor('total_payments', {
    header: t('paymentTrends.numberOfPayments'),
    cell: renderPaymentCountCell,
  }),
  columnHelper.accessor('total_amount', {
    header: t('paymentTrends.totalAmount'),
    cell: renderTotalAmountCell,
  }),
  columnHelper.display({
    id: 'average',
    header: t('paymentTrends.averagePayment'),
    cell: renderAveragePaymentCell,
  }),
];

export default function PaymentTrends() {
  const dispatch = useDispatch();
  const { t } = useTranslation('invoice-reports');
  const { paymentTrends, loading } = useSelector((state) => state.report);
  const [sorting, setSorting] = useState([]);
  const { filters, setFilter, replaceFilters } = useFilterState(INITIAL_PAYMENT_TRENDS_FILTERS);

  useEffect(() => {
    // Default to last 12 months if no filters
    const defaultFilters = { months: 12 };
    dispatch(fetchPaymentTrendsReport(defaultFilters));
  }, [dispatch]);

  const handleApplyFilters = () => {
    dispatch(fetchPaymentTrendsReport(filters));
  };

  const handleClearFilters = () => {
    replaceFilters(INITIAL_PAYMENT_TRENDS_FILTERS);
    dispatch(fetchPaymentTrendsReport({ months: 12 }));
  };

  const handleExport = () => {
    // CSV export is intentionally surfaced as a coming-soon notice.
    toast.info(t('paymentTrends.exportComingSoon'));
  };

  const trendsData = getPaymentTrendRows(paymentTrends);
  const totalPayments = trendsData.reduce((sum, item) => sum + (item.total_payments || 0), 0);
  const totalAmount = trendsData.reduce((sum, item) => sum + (item.total_amount || 0), 0);
  const averagePayment = totalPayments > 0 ? totalAmount / totalPayments : 0;
  const columns = createPaymentTrendColumns(t);

  const table = useReactTable({
    data: trendsData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-96 w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('paymentTrends.title')}
        description={t('paymentTrends.description')}
        backHref="/invoice-reports"
        backLabel={t('common.backToReports')}
        actions={
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            {t('common.exportCsv')}
          </Button>
        }
      />

      <InvoiceFilterCard
        actions={
          <>
            <Button onClick={handleApplyFilters}>{t('common.applyFilters')}</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              {t('common.clear')}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t('paymentTrends.dateFrom')}</label>
            <Input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('paymentTrends.dateTo')}</label>
            <Input
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilter('date_to', e.target.value)}
            />
          </div>
        </div>
      </InvoiceFilterCard>

      <ReportMetricCards
        items={[
          { label: t('paymentTrends.totalPayments'), value: totalPayments },
          { label: t('paymentTrends.totalAmount'), value: `₹${totalAmount.toLocaleString()}` },
          {
            label: t('paymentTrends.averagePayment'),
            value: `₹${averagePayment.toLocaleString()}`,
          },
        ]}
      />

      {trendsData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>{t('paymentTrends.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('paymentTrends.emptyDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{t('paymentTrends.paymentTrend')}</h2>
              <p className="text-sm text-muted-foreground">
                {t('paymentTrends.paymentsReceivedOverTime')}
              </p>
            </div>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={trendsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="period" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis
                  stroke="var(--muted-foreground)"
                  fontSize={12}
                  tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="total_amount"
                  name="Payment Amount"
                  stroke="var(--chart-4)"
                  strokeWidth={2}
                  dot={{ fill: 'var(--chart-4)' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{t('paymentTrends.monthlyBreakdown')}</h2>
              <p className="text-sm text-muted-foreground">
                {t('paymentTrends.detailedPaymentInfo')}
              </p>
            </div>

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
        </>
      )}
    </section>
  );
}
