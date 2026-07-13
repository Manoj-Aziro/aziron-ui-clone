import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import PropTypes from 'prop-types';
import {
  BarChart,
  Bar,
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

import { fetchRevenueReport } from '@/redux/slices/reportSlice';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
const INITIAL_REVENUE_FILTERS = {
  date_from: '',
  date_to: '',
  group_by: 'month',
};
const REVENUE_CURRENCY_SYMBOL = '₹';

const getRevenueData = (revenue) => {
  if (Array.isArray(revenue?.data)) {
    return revenue.data;
  }

  if (Array.isArray(revenue)) {
    return revenue;
  }

  return [];
};

const getRevenuePeriodHeader = (t, groupBy) => {
  if (groupBy === 'month') {
    return t('revenue.month');
  }

  if (groupBy === 'division') {
    return t('revenue.division');
  }

  return t('revenue.team');
};

const RevenueTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="rounded-lg border bg-card p-3 shadow-md">
        <p className="font-medium mb-1">{label}</p>
        <p className="text-sm">
          <span className="text-muted-foreground">Revenue: </span>
          <span className="font-medium">
            {REVENUE_CURRENCY_SYMBOL}
            {payload[0].value.toLocaleString()}
          </span>
        </p>
        <p className="text-sm text-muted-foreground">
          {payload[0]?.payload.total_invoices || 0} invoice(s)
        </p>
      </div>
    );
  }

  return null;
};

RevenueTooltip.propTypes = {
  active: PropTypes.bool,
  payload: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
      payload: PropTypes.shape({
        total_invoices: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      }),
    })
  ),
  label: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

const renderPeriodCell = (info) => <span className="font-medium">{info.getValue()}</span>;

const renderRevenueCell = (info) => <CurrencyDisplay amount={info.getValue()} currency="INR" />;

const renderInvoiceCountCell = (info) => (
  <span className="text-center w-full block">{info.getValue()}</span>
);

const renderPercentageCell = (props) => {
  const totalRevenue = props.table.options.meta?.totalRevenue ?? 0;
  const percentage = totalRevenue > 0 ? (props.row.original.total_revenue / totalRevenue) * 100 : 0;

  return <span className="text-muted-foreground">{percentage.toFixed(1)}%</span>;
};

const createRevenueColumns = (t, groupBy) => [
  columnHelper.accessor('period', {
    header: getRevenuePeriodHeader(t, groupBy),
    cell: renderPeriodCell,
  }),
  columnHelper.accessor('total_revenue', {
    header: t('revenue.revenueLabel'),
    cell: renderRevenueCell,
  }),
  columnHelper.accessor('total_invoices', {
    header: t('revenue.invoicesLabel'),
    cell: renderInvoiceCountCell,
  }),
  columnHelper.display({
    id: 'percentage',
    header: t('revenue.percentOfTotal'),
    cell: renderPercentageCell,
  }),
];

export default function RevenueReport() {
  const dispatch = useDispatch();
  const { t } = useTranslation('invoice-reports');
  const { revenue, loading } = useSelector((state) => state.report);
  const [sorting, setSorting] = useState([]);
  const { filters, setFilter, replaceFilters } = useFilterState(INITIAL_REVENUE_FILTERS);

  useEffect(() => {
    dispatch(fetchRevenueReport(filters));
    // Keep the initial fetch on mount; subsequent filter requests are user-triggered via Apply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const handleApplyFilters = () => {
    dispatch(fetchRevenueReport(filters));
  };

  const handleClearFilters = () => {
    replaceFilters(INITIAL_REVENUE_FILTERS);
    dispatch(fetchRevenueReport(INITIAL_REVENUE_FILTERS));
  };

  const handleExport = () => {
    // CSV export is intentionally surfaced as a coming-soon notice.
    toast.info(t('revenue.exportComingSoon'));
  };
  const revenueData = getRevenueData(revenue);
  const totalRevenue = revenueData.reduce((sum, item) => sum + item.total_revenue, 0);
  const averageRevenue = revenueData.length > 0 ? totalRevenue / revenueData.length : 0;

  const columns = createRevenueColumns(t, filters.group_by);

  const table = useReactTable({
    data: revenueData,
    columns,
    meta: { totalRevenue },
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
        title={t('revenue.title')}
        description={t('revenue.description')}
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
            <Button onClick={handleApplyFilters}>{t('common.apply')}</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              {t('common.clear')}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t('revenue.dateFrom')}</label>
            <Input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('revenue.dateTo')}</label>
            <Input
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilter('date_to', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('revenue.groupBy')}</label>
            <Select
              value={filters.group_by}
              onValueChange={(value) => setFilter('group_by', value)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month">{t('revenue.month')}</SelectItem>
                <SelectItem value="division">{t('revenue.division')}</SelectItem>
                <SelectItem value="team">{t('revenue.team')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </InvoiceFilterCard>

      <ReportMetricCards
        items={[
          { label: t('revenue.totalRevenue'), value: `₹${totalRevenue.toLocaleString()}` },
          {
            label: t('revenue.averagePer', { groupBy: filters.group_by }),
            value: `₹${averageRevenue.toLocaleString()}`,
          },
          { label: t('revenue.dataPoints'), value: revenueData.length },
        ]}
      />

      {/* Revenue Chart */}
      {revenueData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>{t('revenue.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('revenue.emptyDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{t('revenue.revenueTrend')}</h2>
              <p className="text-sm text-muted-foreground">
                {t('revenue.groupedBy', { groupBy: filters.group_by })}
              </p>
            </div>
            <ResponsiveContainer width="100%" height={320}>
              {filters.group_by === 'month' ? (
                <LineChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="period" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={12}
                    tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip content={<RevenueTooltip />} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="total_revenue"
                    name="Revenue"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    dot={{ fill: 'var(--chart-1)' }}
                  />
                </LineChart>
              ) : (
                <BarChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="period" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={12}
                    tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip content={<RevenueTooltip />} />
                  <Legend />
                  <Bar
                    dataKey="total_revenue"
                    name="Revenue"
                    fill="var(--chart-3)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Detailed Table */}
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{t('revenue.revenueBreakdown')}</h2>
              <p className="text-sm text-muted-foreground">
                {t('revenue.detailedBreakdown', { groupBy: filters.group_by })}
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
