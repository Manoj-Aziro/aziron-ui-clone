import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FileText, DollarSign, AlertCircle, TrendingUp } from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

import { fetchDashboardReport } from '@/redux/slices/reportSlice';
import { fetchInvoices } from '@/redux/slices/invoiceSlice';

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
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';

function DashboardTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border bg-card p-3 shadow-md">
        <p className="font-medium mb-1">{label}</p>
        {payload.map((entry, index) => (
          <p key={index} className="text-sm" style={{ color: entry.color }}>
            {entry.name}: ₹{(entry.value || 0).toLocaleString()}
          </p>
        ))}
      </div>
    );
  }
  return null;
}

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const resolveInvoiceId = (invoice) => {
  const candidate = invoice?.id ?? invoice?.invoice_id;
  if (candidate == null) return null;

  const normalized = String(candidate).trim();
  if (!normalized || normalized === 'undefined' || normalized === 'null') {
    return null;
  }

  return normalized;
};

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { dashboard, loading } = useSelector((state) => state.report);
  const { invoices } = useSelector((state) => state.invoice);

  useEffect(() => {
    dispatch(fetchDashboardReport());
    dispatch(fetchInvoices({ limit: 10, sort: '-created_at' })); // Get 10 most recent invoices
  }, [dispatch]);

  const recentInvoices = invoices.slice(0, 10);

  // Support both legacy dashboard shape and current backend payload shape.
  const dashboardData = dashboard?.data ?? dashboard ?? {};
  const statsSource = dashboardData?.stats ?? dashboardData;
  const stats = {
    total_invoices: toNumber(statsSource?.total_invoices),
    total_value: toNumber(statsSource?.total_value ?? statsSource?.total_invoice_value),
    total_outstanding: toNumber(statsSource?.total_outstanding),
    collection_rate: toNumber(statsSource?.collection_rate),
  };

  const hasRevenueTrend =
    Array.isArray(dashboardData?.revenue_trend) && dashboardData.revenue_trend.length > 0;

  const revenueData = hasRevenueTrend
    ? dashboardData.revenue_trend.map((item) => ({
        month: item?.month || '',
        revenue: toNumber(item?.revenue),
      }))
    : Object.entries(dashboardData?.revenue_by_division || {}).map(([division, revenue]) => ({
        division,
        revenue: toNumber(revenue),
      }));

  const agingData = Array.isArray(dashboardData?.aging_summary) ? dashboardData.aging_summary : [];

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">Invoice Dashboard</h1>
          <p className="text-muted-foreground">Overview of your invoice management system</p>
        </header>
        <div className="grid items-stretch gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">Invoice Dashboard</h1>
        <p className="text-muted-foreground">Overview of your invoice management system</p>
      </header>

      {/* Stats Cards */}
      <div className="grid items-stretch gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
        {/* Total Invoices */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Total Invoices</span>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="text-3xl font-bold">{stats.total_invoices}</p>
            <p className="text-xs text-muted-foreground">All time</p>
          </div>
        </div>

        {/* Total Value */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Total Value</span>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="text-3xl font-bold">₹{(stats.total_value || 0).toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">All invoices</p>
          </div>
        </div>

        {/* Outstanding Amount */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Outstanding</span>
            <AlertCircle className="h-4 w-4 text-orange-500" />
          </div>
          <div className="space-y-1">
            <p className="text-3xl font-bold text-orange-500">
              ₹{(stats.total_outstanding || 0).toLocaleString()}
            </p>
            <p className="text-xs text-muted-foreground">Pending collection</p>
          </div>
        </div>

        {/* Collection Rate */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Collection Rate</span>
            <TrendingUp className="h-4 w-4 text-green-500" />
          </div>
          <div className="space-y-1">
            <p className="text-3xl font-bold text-green-500">
              {(stats.collection_rate || 0).toFixed(1)}%
            </p>
            <p className="text-xs text-muted-foreground">Payment success rate</p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Trend Chart */}
        <div className="rounded-lg border bg-card p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Revenue Trend</h2>
            <p className="text-sm text-muted-foreground">
              {hasRevenueTrend ? 'Last 6 months' : 'By division'}
            </p>
          </div>
          {revenueData.length === 0 ? (
            <div className="h-80 flex items-center justify-center">
              <p className="text-muted-foreground">No revenue data available</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              {hasRevenueTrend ? (
                <LineChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip content={<DashboardTooltip />} />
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
                  <XAxis dataKey="division" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip content={<DashboardTooltip />} />
                  <Legend />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill="hsl(var(--chart-1))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
        </div>

        {/* Aging Chart */}
        <div className="rounded-lg border bg-card p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Invoice Aging</h2>
            <p className="text-sm text-muted-foreground">Outstanding by age</p>
          </div>
          {agingData.length === 0 ? (
            <div className="h-80 flex items-center justify-center">
              <p className="text-muted-foreground">No aging data available</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={agingData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="bucket" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                />
                <Tooltip content={<DashboardTooltip />} />
                <Legend />
                <Bar
                  dataKey="amount"
                  name="Outstanding"
                  fill="hsl(var(--chart-2))"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Recent Invoices */}
      <div className="rounded-lg border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Recent Invoices</h2>
            <p className="text-sm text-muted-foreground">Latest 10 invoices</p>
          </div>
          <button
            onClick={() => navigate('/invoices/list')}
            className="text-sm text-az-primary hover:underline"
          >
            View All
          </button>
        </div>

        {recentInvoices.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No invoices yet</EmptyTitle>
              <EmptyDescription>Create your first invoice to see it here</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Outstanding</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentInvoices.map((invoice) => {
                const invoiceId = resolveInvoiceId(invoice);

                return (
                  <TableRow
                    key={invoiceId || invoice.invoice_number}
                    className={invoiceId ? 'cursor-pointer hover:bg-muted/50' : ''}
                    onClick={() => {
                      if (invoiceId) navigate(`/invoices/${invoiceId}`);
                    }}
                  >
                  <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                  <TableCell>
                    <DateDisplay date={invoice.invoice_date} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {invoice.customer?.name || 'Unknown'}
                  </TableCell>
                  <TableCell>
                    <CurrencyDisplay amount={invoice.total_amount} currency={invoice.currency} />
                  </TableCell>
                  <TableCell>
                    <CurrencyDisplay
                      amount={invoice.outstanding_amount}
                      currency={invoice.currency}
                    />
                  </TableCell>
                  <TableCell>
                    <InvoiceStatusBadge status={invoice.status} />
                  </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </section>
  );
}
