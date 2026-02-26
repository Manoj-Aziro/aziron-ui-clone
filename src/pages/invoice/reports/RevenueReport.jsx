import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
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

const columnHelper = createColumnHelper();

export default function RevenueReport() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { revenue, loading } = useSelector((state) => state.report);
  const [sorting, setSorting] = useState([]);
  const [filters, setFilters] = useState({
    date_from: '',
    date_to: '',
    group_by: 'month',
  });

  useEffect(() => {
    dispatch(fetchRevenueReport(filters));
  }, [dispatch]);

  const handleApplyFilters = () => {
    dispatch(fetchRevenueReport(filters));
  };

  const handleClearFilters = () => {
    const defaultFilters = { date_from: '', date_to: '', group_by: 'month' };
    setFilters(defaultFilters);
    dispatch(fetchRevenueReport(defaultFilters));
  };

  const handleExport = () => {
    // TODO: Implement CSV export
    toast.info('Export feature coming soon');
  };

  const revenueData = Array.isArray(revenue?.data)
    ? revenue.data
    : Array.isArray(revenue)
      ? revenue
      : [];
  const totalRevenue = revenueData.reduce((sum, item) => sum + item.revenue, 0);
  const averageRevenue = revenueData.length > 0 ? totalRevenue / revenueData.length : 0;

  // Custom tooltip for charts
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-lg border bg-card p-3 shadow-md">
          <p className="font-medium mb-1">{label}</p>
          <p className="text-sm">
            <span className="text-muted-foreground">Revenue: </span>
            <span className="font-medium">₹{payload[0].value.toLocaleString()}</span>
          </p>
          {payload[0].payload.invoice_count && (
            <p className="text-sm text-muted-foreground">
              {payload[0].payload.invoice_count} invoice(s)
            </p>
          )}
        </div>
      );
    }
    return null;
  };

  const columns = [
    columnHelper.accessor('group', {
      header: filters.group_by === 'month' ? 'Month' : filters.group_by === 'division' ? 'Division' : 'Team',
      cell: (info) => <span className="font-medium">{info.getValue()}</span>,
    }),
    columnHelper.accessor('revenue', {
      header: 'Revenue',
      cell: (info) => <CurrencyDisplay amount={info.getValue()} currency="INR" />,
    }),
    columnHelper.accessor('invoice_count', {
      header: '# of Invoices',
      cell: (info) => (
        <span className="text-center w-full block">{info.getValue()}</span>
      ),
    }),
    columnHelper.display({
      id: 'percentage',
      header: '% of Total',
      cell: (props) => {
        const percentage = totalRevenue > 0 ? (props.row.original.revenue / totalRevenue) * 100 : 0;
        return (
          <span className="text-muted-foreground">
            {percentage.toFixed(1)}%
          </span>
        );
      },
    }),
  ];

  const table = useReactTable({
    data: revenueData,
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
            <h1 className="text-3xl font-semibold text-foreground">Revenue Analysis</h1>
            <p className="text-muted-foreground mt-1">
              Analyze revenue trends by month, division, or team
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
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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

          <div className="space-y-2">
            <label className="text-sm font-medium">Group By</label>
            <Select
              value={filters.group_by}
              onValueChange={(value) => setFilters({ ...filters, group_by: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Month</SelectItem>
                <SelectItem value="division">Division</SelectItem>
                <SelectItem value="team">Team</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 flex items-end gap-2">
            <Button onClick={handleApplyFilters}>Apply</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              Clear
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Revenue</p>
          <p className="text-3xl font-bold mt-2">
            ₹{totalRevenue.toLocaleString()}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Average per {filters.group_by}</p>
          <p className="text-3xl font-bold mt-2">
            ₹{averageRevenue.toLocaleString()}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Data Points</p>
          <p className="text-3xl font-bold mt-2">
            {revenueData.length}
          </p>
        </div>
      </div>

      {/* Revenue Chart */}
      {revenueData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>No revenue data</EmptyTitle>
            <EmptyDescription>
              No revenue data available for the selected period
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Revenue Trend</h2>
              <p className="text-sm text-muted-foreground">
                Grouped by {filters.group_by}
              </p>
            </div>
            <ResponsiveContainer width="100%" height={320}>
              {filters.group_by === 'month' ? (
                <LineChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="group"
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
                    dataKey="revenue"
                    name="Revenue"
                    stroke="hsl(var(--chart-1))"
                    strokeWidth={2}
                    dot={{ fill: 'hsl(var(--chart-1))' }}
                  />
                </LineChart>
              ) : (
                <BarChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="group"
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
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill="hsl(var(--chart-3))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Detailed Table */}
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Revenue Breakdown</h2>
              <p className="text-sm text-muted-foreground">
                Detailed breakdown by {filters.group_by}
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
