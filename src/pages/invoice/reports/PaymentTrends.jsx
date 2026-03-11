import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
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

export default function PaymentTrends() {
  const dispatch = useDispatch();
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
    // TODO: Implement CSV export
    toast.info('Export feature coming soon');
  };

  const trendsData = Array.isArray(paymentTrends?.trends)
    ? paymentTrends.trends
    : Array.isArray(paymentTrends)
      ? paymentTrends
      : [];
  const totalPayments = trendsData.reduce((sum, item) => sum + (item.total_payments || 0), 0);
  const totalAmount = trendsData.reduce((sum, item) => sum + (item.total_amount || 0), 0);
  const averagePayment = totalPayments > 0 ? totalAmount / totalPayments : 0;

  // Custom tooltip for chart
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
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

  const columns = [
    columnHelper.accessor('period', {
      header: 'Month',
      cell: (info) => <span className="font-medium">{info.getValue()}</span>,
    }),
    columnHelper.accessor('total_payments', {
      header: '# of Payments',
      cell: (info) => <span className="text-center w-full block">{info.getValue()}</span>,
    }),
    columnHelper.accessor('total_amount', {
      header: 'Total Amount',
      cell: (info) => <CurrencyDisplay amount={info.getValue()} currency="INR" />,
    }),
    columnHelper.display({
      id: 'average',
      header: 'Average Payment',
      cell: (props) => {
        const avg =
          props.row.original.total_payments > 0
            ? props.row.original.total_amount / props.row.original.total_payments
            : 0;
        return <CurrencyDisplay amount={avg} currency="INR" />;
      },
    }),
  ];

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
        title="Payment Trends"
        description="Visualize payment collection trends over time"
        backHref="/invoice-reports"
        backLabel="Back to Reports"
        actions={
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        }
      />

      <InvoiceFilterCard
        actions={
          <>
            <Button onClick={handleApplyFilters}>Apply Filters</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              Clear
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Date From</label>
            <Input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Date To</label>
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
          { label: 'Total Payments', value: totalPayments },
          { label: 'Total Amount', value: `₹${totalAmount.toLocaleString()}` },
          { label: 'Average Payment', value: `₹${averagePayment.toLocaleString()}` },
        ]}
      />

      {/* Payment Trends Chart */}
      {trendsData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>No payment data</EmptyTitle>
            <EmptyDescription>No payment data available for the selected period</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Payment Trend</h2>
              <p className="text-sm text-muted-foreground">Payments received over time</p>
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

          {/* Detailed Table */}
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Monthly Breakdown</h2>
              <p className="text-sm text-muted-foreground">Detailed payment information by month</p>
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
