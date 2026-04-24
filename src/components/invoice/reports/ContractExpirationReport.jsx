import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import { fetchMsaExpirationReport, fetchSowExpirationReport } from '@/redux/slices/reportSlice';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { ReportMetricCards } from '@/components/invoice/reports/ReportMetricCards';
import CsvExportButton from '@/components/ui/CSVExportButton';

const STATUS_BADGE_VARIANT = {
  expired: 'destructive',
  expiring_soon: 'secondary',
  active: 'default',
};

const normalizeRows = (reportType, response) => {
  const payload = response?.data ?? response;
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];

  const normalized = rows.map((item) => {
    if (reportType === 'customer') {
      return {
        id: item.customer_id,
        primaryName: item.customer_name || '-',
        secondaryName: '',
        expiryDate: item.msa_end_date,
        daysToExpiry: Number(item.days_to_expiry ?? 0),
        status: String(item.status || '').toLowerCase(),
      };
    }

    return {
      id: item.project_id,
      primaryName: item.project_name || '-',
      secondaryName: item.customer_name || '-',
      expiryDate: item.end_date,
      daysToExpiry: Number(item.days_to_expiry ?? 0),
      status: String(item.status || '').toLowerCase(),
    };
  });

  return normalized.sort((left, right) => left.daysToExpiry - right.daysToExpiry);
};

export default function ContractExpirationReport({ reportType, title, description }) {
  const dispatch = useDispatch();
  const { t } = useTranslation('invoice-reports');

  const getStatusLabel = useCallback(
    (status) => t(`reports.expiration.status.${status}`, status),
    [t]
  );

  const getExpiryLabel = (days) => {
    if (days < 0) {
      const overdueDays = Math.abs(days);
      return t(
        overdueDays === 1
          ? 'reports.expiration.expiryLabel.overdue_singular'
          : 'reports.expiration.expiryLabel.overdue_plural',
        { count: overdueDays }
      );
    }

    if (days === 0) {
      return t('reports.expiration.expiryLabel.expirestoday');
    }

    return t(
      days === 1
        ? 'reports.expiration.expiryLabel.remaining_singular'
        : 'reports.expiration.expiryLabel.remaining_plural',
      { count: days }
    );
  };

  const getStatusVariant = (status) => STATUS_BADGE_VARIANT[status] || 'outline';

  const { loading, error, msaExpirationReport, sowExpirationReport } = useSelector(
    (state) => state.report
  );

  useEffect(() => {
    if (reportType === 'customer') {
      dispatch(fetchMsaExpirationReport());
      return;
    }

    dispatch(fetchSowExpirationReport());
  }, [dispatch, reportType]);

  const sourceData = reportType === 'customer' ? msaExpirationReport : sowExpirationReport;
  const rows = useMemo(() => normalizeRows(reportType, sourceData), [reportType, sourceData]);

  const metrics = useMemo(() => {
    const expired = rows.filter((row) => row.status === 'expired').length;
    const expiringSoon = rows.filter((row) => row.status === 'expiring_soon').length;
    const active = rows.filter((row) => row.status === 'active').length;

    return {
      total: rows.length,
      expired,
      expiringSoon,
      active,
    };
  }, [rows]);

  const csvData = useMemo(() => {
    const primaryColumnHeader =
      reportType === 'customer'
        ? t('reports.expiration.columns.customer')
        : t('reports.expiration.columns.project');
    return rows.map((row) => ({
      [primaryColumnHeader]: row.primaryName,
      ...(reportType === 'project'
        ? { [t('reports.expiration.columns.customer')]: row.secondaryName }
        : {}),
      [t('reports.expiration.columns.expiryDate')]: row.expiryDate || '-',
      [t('reports.expiration.columns.daysToExpiry')]: row.daysToExpiry,
      [t('reports.expiration.columns.status')]: getStatusLabel(row.status),
    }));
  }, [reportType, rows, t, getStatusLabel]);

  const metricItems = useMemo(
    () => [
      {
        label: t('reports.expiration.metrics.total'),
        value: metrics.total.toLocaleString(),
      },
      {
        label: t('reports.expiration.metrics.expiringSoon'),
        value: metrics.expiringSoon.toLocaleString(),
      },
      {
        label: t('reports.expiration.metrics.expired'),
        value: metrics.expired.toLocaleString(),
      },
      {
        label: t('reports.expiration.metrics.active'),
        value: metrics.active.toLocaleString(),
      },
    ],
    [metrics.active, metrics.expired, metrics.expiringSoon, metrics.total, t]
  );

  if (loading && rows.length === 0) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-[24rem] w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={title}
        description={description}
        backHref="/invoice-reports"
        backLabel={t('common.backToReports')}
        actions={
          <CsvExportButton
            data={csvData}
            filename={
              reportType === 'customer'
                ? 'customer_msa_expiration_report.csv'
                : 'project_sow_expiration_report.csv'
            }
          />
        }
      />

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {t('reports.expiration.loadError')}
        </div>
      ) : null}

      <ReportMetricCards items={metricItems} />
      {rows.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('reports.expiration.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('reports.expiration.emptyDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {reportType === 'customer'
                    ? t('reports.expiration.columns.customer')
                    : t('reports.expiration.columns.project')}
                </TableHead>
                {reportType === 'project' ? (
                  <TableHead>{t('reports.expiration.columns.customer')}</TableHead>
                ) : null}
                <TableHead>{t('reports.expiration.columns.expiryDate')}</TableHead>
                <TableHead className="text-right">
                  {t('reports.expiration.columns.daysToExpiry')}
                </TableHead>
                <TableHead>{t('reports.expiration.columns.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.primaryName}</TableCell>
                  {reportType === 'project' ? <TableCell>{row.secondaryName}</TableCell> : null}
                  <TableCell>
                    {row.expiryDate ? <DateDisplay date={row.expiryDate} /> : '-'}
                  </TableCell>
                  <TableCell className="text-right">{getExpiryLabel(row.daysToExpiry)}</TableCell>
                  <TableCell>
                    <Badge variant={getStatusVariant(row.status)}>
                      {getStatusLabel(row.status)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

ContractExpirationReport.propTypes = {
  reportType: PropTypes.oneOf(['customer', 'project']).isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
};
