import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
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

const columnHelper = createColumnHelper();

export default function PaymentTrends() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { paymentTrends, loading } = useSelector((state) => state.report);
  const [sorting, setSorting] = useState([]);
  const [filters, setFilters] = useState({
    date_from: '',
    date_to: '',
  });

  useEffect(() => {
    // Default to last 12 months if no filters
    const defaultFilters = { months: 12 };
    dispatch(fetchPaymentTrendsReport(defaultFilters));
  }, [dispatch]);

  const handleApplyFilters = () => {
    dispatch(fetchPaymentTrendsReport(filters));
  };

  const handleClearFilters = () => {
    const defaultFilters = { date_from: '', date_to: '' };
    setFilters(defaultFilters);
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
          <p className="text-sm text-muted-foreground">
            {data.total_payments} payment(s)
          </p>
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
      cell: (info) => (
        <span className="text-center w-full block">{info.getValue()}</span>
      ),
    }),
    columnHelper.accessor('total_amount', {
      header: 'Total Amount',
      cell: (info) => <CurrencyDisplay amount={info.getValue()} currency="INR" />,
    }),
    columnHelper.display({
      id: 'average',
      header: 'Average Payment',
      cell: (props) => {
        const avg = props.row.original.total_payments > 0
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
      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/invoice-reports')}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Reports
          </Button>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-foreground">Payment Trends</h1>
            <p className="text-muted-foreground mt-1">
              Visualize payment collection trends over time
            </p>
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </header>

      {/* Filters */}
      <div className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Date From</label>
            <Input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Date To</label>
            <Input
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
            />
          </div>

          <div className="space-y-2 flex items-end gap-2">
            <Button onClick={handleApplyFilters}>Apply Filters</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              Clear
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Payments</p>
          <p className="text-3xl font-bold mt-2">
            {totalPayments}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Amount</p>
          <p className="text-3xl font-bold mt-2">
            ₹{totalAmount.toLocaleString()}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Average Payment</p>
          <p className="text-3xl font-bold mt-2">
            ₹{averagePayment.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Payment Trends Chart */}
      {trendsData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>No payment data</EmptyTitle>
            <EmptyDescription>
              No payment data available for the selected period
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Payment Trend</h2>
              <p className="text-sm text-muted-foreground">
                Payments received over time
              </p>
            </div>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={trendsData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="period"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="total_amount"
                  name="Payment Amount"
                  stroke="hsl(var(--chart-4))"
                  strokeWidth={2}
                  dot={{ fill: 'hsl(var(--chart-4))' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Detailed Table */}
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Monthly Breakdown</h2>
              <p className="text-sm text-muted-foreground">
                Detailed payment information by month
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
