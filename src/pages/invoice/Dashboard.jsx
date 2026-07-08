import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PropTypes from 'prop-types';
import { FileText, DollarSign, AlertCircle, TrendingUp, Receipt } from 'lucide-react';
import { useCurrencyPreference } from '@/hooks/useCurrencyPreference';
import { CurrencySelector } from '@/components/invoice/CurrencySelector';
import { DatePicker } from '@/components/invoice/DatePicker';
import { getCurrencySymbol } from '@/services/invoiceApiService';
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
import { resolveInvoiceId } from './shared/invoiceIdentity';

const DASHBOARD_STAT_SKELETON_KEYS = [
  'stat-total-invoices',
  'stat-total-value',
  'stat-outstanding',
  'stat-reimbursement',
  'stat-collection-rate',
];

const CHART_SKELETON_KEYS = ['chart-revenue', 'chart-aging'];

const tooltipPayloadPropType = PropTypes.shape({
  color: PropTypes.string,
  dataKey: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
});

function DashboardTooltip({ active, payload, label, currencySymbol }) {
  if (active && payload?.length) {
    return (
      <div className="rounded-lg border bg-card p-3 shadow-md">
        <p className="font-medium mb-1">{label}</p>
        {payload.map((entry) => (
          <p
            key={`${entry.dataKey ?? entry.name}-${entry.name}`}
            className="text-sm"
            style={{ color: entry.color }}
          >
            {entry.name}: {currencySymbol}
            {(entry.value || 0).toLocaleString()}
          </p>
        ))}
      </div>
    );
  }
  return null;
}

DashboardTooltip.propTypes = {
  active: PropTypes.bool,
  payload: PropTypes.arrayOf(tooltipPayloadPropType),
  label: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  currencySymbol: PropTypes.string,
};

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function Dashboard() {
  const { t } = useTranslation(['invoice-dashboard', 'invoice-common']);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [selectedCurrency, setSelectedCurrency] = useCurrencyPreference('USD');
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const { dashboard, loading } = useSelector((state) => state.report);
  const { invoices } = useSelector((state) => state.invoice);

  useEffect(() => {
    const params = { currency: selectedCurrency };
    if (startDate) {
      params.date_from = startDate.toISOString().split('T')[0];
    }
    if (endDate) {
      params.date_to = endDate.toISOString().split('T')[0];
    }
    dispatch(fetchDashboardReport(params));
    dispatch(fetchInvoices({ limit: 10, sort: '-created_at' }));
  }, [dispatch, selectedCurrency, startDate, endDate]);

  const recentInvoices = invoices.slice(0, 10);

  // Support both legacy dashboard shape and current backend payload shape.
  const dashboardData = dashboard?.data ?? dashboard ?? {};
  const statsSource = dashboardData?.stats ?? dashboardData;
  const reportCurrency = dashboardData?.currency || selectedCurrency;
  const currencySymbol = getCurrencySymbol(reportCurrency);

  const stats = {
    total_invoices: toNumber(statsSource?.total_invoices),
    total_value: toNumber(statsSource?.total_value ?? statsSource?.total_invoice_value),
    total_outstanding: toNumber(statsSource?.total_outstanding),
    total_reimbursement: toNumber(statsSource?.total_reimbursement),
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
          <h1 className="text-3xl font-semibold text-foreground">{t('dashboard.title')}</h1>
          <p className="text-muted-foreground">{t('dashboard.subtitle')}</p>
        </header>
        <div className="grid items-stretch gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-5">
          {DASHBOARD_STAT_SKELETON_KEYS.map((skeletonKey) => (
            <div key={skeletonKey} className="rounded-lg border bg-muted/30 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-24 bg-secondary" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-8 w-32 bg-secondary" />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {CHART_SKELETON_KEYS.map((skeletonKey) => (
            <div key={skeletonKey} className="rounded-lg border bg-muted/30 p-6 space-y-4">
              <div className="space-y-2">
                <Skeleton className="h-5 w-40 bg-secondary" />
                <Skeleton className="h-4 w-32 bg-secondary" />
              </div>
              <Skeleton className="h-80 w-full bg-secondary" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold text-foreground">{t('dashboard.title')}</h1>
            <p className="text-muted-foreground">{t('dashboard.subtitle')}</p>
          </div>
          <CurrencySelector value={selectedCurrency} onChange={setSelectedCurrency} />
        </div>
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium">{t('dashboard.filters.from')}</label>
            <DatePicker
              value={startDate}
              onChange={setStartDate}
              placeholder={t('dashboard.filters.startDatePlaceholder')}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium">{t('dashboard.filters.to')}</label>
            <DatePicker
              value={endDate}
              onChange={setEndDate}
              placeholder={t('dashboard.filters.endDatePlaceholder')}
            />
          </div>
          {(startDate || endDate) && (
            <button
              onClick={() => {
                setStartDate(null);
                setEndDate(null);
              }}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {t('dashboard.filters.clearDates')}
            </button>
          )}
        </div>
      </header>

      {/* Stats Cards */}
      <div className="grid items-stretch gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-5">
        {/* Total Invoices */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {t('dashboard.stats.totalInvoices')}
            </span>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="text-3xl font-bold">{stats.total_invoices}</p>
            <p className="text-xs text-muted-foreground">{t('dashboard.stats.allTime')}</p>
          </div>
        </div>

        {/* Total Value */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{t('dashboard.stats.totalValue')}</span>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="text-2xl lg:text-3xl font-bold break-words">
              {currencySymbol}
              {(stats.total_value || 0).toLocaleString()}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('dashboard.stats.allInvoices', { currency: reportCurrency })}
            </p>
          </div>
        </div>

        {/* Outstanding Amount */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {t('dashboard.stats.outstanding')}
            </span>
            <AlertCircle className="h-4 w-4 text-orange-500" />
          </div>
          <div className="space-y-1">
            <p className="text-2xl lg:text-3xl font-bold text-orange-500 break-words">
              {currencySymbol}
              {(stats.total_outstanding || 0).toLocaleString()}
            </p>
            <p className="text-xs text-muted-foreground">
              {t('dashboard.stats.pendingCollection', { currency: reportCurrency })}
            </p>
          </div>
        </div>

        {/* Reimbursement */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {t('dashboard.stats.reimbursement')}
            </span>
            <Receipt className="h-4 w-4 text-blue-500" />
          </div>
          <div className="space-y-1">
            <p className="text-2xl lg:text-3xl font-bold text-blue-500 break-words">
              {currencySymbol}
              {(stats.total_reimbursement || 0).toLocaleString()}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(
                startDate || endDate ? 'dashboard.stats.selectedPeriod' : 'dashboard.stats.allTime',
                { currency: reportCurrency }
              )}
            </p>
          </div>
        </div>

        {/* Collection Rate */}
        <div className="rounded-lg border bg-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              {t('dashboard.stats.collectionRate')}
            </span>
            <TrendingUp className="h-4 w-4 text-green-500" />
          </div>
          <div className="space-y-1">
            <p className="text-3xl font-bold text-green-500">
              {(stats.collection_rate || 0).toFixed(1)}%
            </p>
            <p className="text-xs text-muted-foreground">
              {t('dashboard.stats.paymentSuccessRate')}
            </p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Trend Chart */}
        <div className="rounded-lg border bg-card p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{t('dashboard.charts.revenueTrend.title')}</h2>
            <p className="text-sm text-muted-foreground">
              {hasRevenueTrend
                ? t('dashboard.charts.revenueTrend.last6Months')
                : t('dashboard.charts.revenueTrend.byDivision')}
            </p>
          </div>
          {revenueData.length === 0 ? (
            <div className="h-80 flex items-center justify-center">
              <p className="text-muted-foreground">{t('dashboard.charts.revenueTrend.noData')}</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              {hasRevenueTrend ? (
                <LineChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={12}
                    tickFormatter={(value) => `${currencySymbol}${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip content={<DashboardTooltip currencySymbol={currencySymbol} />} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    name={t('dashboard.charts.revenueTrend.revenue')}
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    dot={{ fill: 'var(--chart-1)' }}
                  />
                </LineChart>
              ) : (
                <BarChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="division" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis
                    stroke="var(--muted-foreground)"
                    fontSize={12}
                    tickFormatter={(value) => `${currencySymbol}${(value / 1000).toFixed(0)}K`}
                  />
                  <Tooltip content={<DashboardTooltip currencySymbol={currencySymbol} />} />
                  <Legend />
                  <Bar
                    dataKey="revenue"
                    name={t('dashboard.charts.revenueTrend.revenue')}
                    fill="var(--chart-1)"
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
            <h2 className="text-lg font-semibold">{t('dashboard.charts.aging.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('dashboard.charts.aging.subtitle')}</p>
          </div>
          {agingData.length === 0 ? (
            <div className="h-80 flex items-center justify-center">
              <p className="text-muted-foreground">{t('dashboard.charts.aging.noData')}</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={agingData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="bucket" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis
                  stroke="var(--muted-foreground)"
                  fontSize={12}
                  tickFormatter={(value) => `${currencySymbol}${(value / 1000).toFixed(0)}K`}
                />
                <Tooltip content={<DashboardTooltip currencySymbol={currencySymbol} />} />
                <Legend />
                <Bar
                  dataKey="amount"
                  name={t('dashboard.charts.aging.outstanding')}
                  fill="var(--chart-2)"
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
            <h2 className="text-lg font-semibold">{t('dashboard.recentInvoices.title')}</h2>
            <p className="text-sm text-muted-foreground">
              {t('dashboard.recentInvoices.subtitle')}
            </p>
          </div>
          <button
            onClick={() => navigate('/invoices/list')}
            className="text-sm text-az-primary hover:underline"
          >
            {t('dashboard.recentInvoices.viewAll')}
          </button>
        </div>

        {recentInvoices.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t('dashboard.recentInvoices.empty.title')}</EmptyTitle>
              <EmptyDescription>{t('dashboard.recentInvoices.empty.description')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('dashboard.recentInvoices.table.invoiceNumber')}</TableHead>
                <TableHead>{t('dashboard.recentInvoices.table.date')}</TableHead>
                <TableHead>{t('dashboard.recentInvoices.table.customer')}</TableHead>
                <TableHead>{t('dashboard.recentInvoices.table.amount')}</TableHead>
                <TableHead>{t('dashboard.recentInvoices.table.outstanding')}</TableHead>
                <TableHead>{t('dashboard.recentInvoices.table.status')}</TableHead>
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
                      {invoice.customer?.name || t('invoice-common:common.unknown')}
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
