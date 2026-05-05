import PropTypes from 'prop-types';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { ChevronsUpDown, Search } from 'lucide-react';

import { fetchMsaExpirationReport, fetchSowExpirationReport } from '@/redux/slices/reportSlice';

import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { ReportMetricCards } from '@/components/invoice/reports/ReportMetricCards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import CsvExportButton from '@/components/ui/CSVExportButton';

const STATUS_BADGE_VARIANT = {
  expired: 'destructive',
  expiring_soon: 'secondary',
  active: 'default',
};

const EXPIRATION_STATUS_OPTIONS = ['expired', 'expiring_soon', 'active'];

const toTrimmedText = (value) => String(value ?? '').trim();
const normalizeSearchText = (value) => toTrimmedText(value).toLowerCase();

function MultiSelectFilter({
  label,
  placeholder,
  options,
  selectedValues,
  onChange,
  emptyText,
  searchPlaceholder,
}) {
  const { t } = useTranslation('invoice-reports');
  const triggerId = useId();
  const labelId = `${triggerId}-label`;
  const valueId = `${triggerId}-value`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showImplicitAll, setShowImplicitAll] = useState(true);
  const optionValues = useMemo(() => options.map((option) => option.value), [options]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const displayAll = useMemo(() => {
    if (optionValues.length === 0) return false;

    const fullySelected = optionValues.every((value) => selectedSet.has(value));
    return (selectedValues.length === 0 && showImplicitAll) || fullySelected;
  }, [optionValues, selectedSet, selectedValues.length, showImplicitAll]);

  const selectedLabel = useMemo(() => {
    if (displayAll) return placeholder;
    if (selectedValues.length === 0) return t('reports.expiration.filters.selectLabel', { label });

    return options
      .filter((option) => selectedSet.has(option.value))
      .map((option) => option.label)
      .join(', ');
  }, [displayAll, label, options, placeholder, selectedSet, selectedValues.length, t]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) {
      return options;
    }

    return options.filter((option) => {
      const haystack = [option.label, option.value, ...(option.keywords || [])]
        .map(normalizeSearchText)
        .join(' ');

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  const toggleValue = (value) => {
    let nextValues;

    if (displayAll) {
      nextValues = optionValues.filter((item) => item !== value);
    } else if (selectedSet.has(value)) {
      nextValues = selectedValues.filter((item) => item !== value);
    } else {
      nextValues = [...selectedValues, value];
    }

    if (showImplicitAll) {
      setShowImplicitAll(false);
    }

    onChange(nextValues);
  };

  const handleSelectAllToggle = () => {
    if (optionValues.length === 0) return;

    if (displayAll) {
      setShowImplicitAll(false);
      onChange([]);
      return;
    }

    setShowImplicitAll(true);
    onChange([]);
  };

  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);

    if (!nextOpen) {
      setQuery('');
    }
  };

  return (
    <div className="space-y-2">
      <label id={labelId} className="text-sm font-medium">
        {label}
      </label>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            id={triggerId}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-labelledby={`${labelId} ${valueId}`}
            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span
              id={valueId}
              className={`truncate text-left ${
                displayAll || selectedValues.length > 0
                  ? 'text-foreground'
                  : 'text-muted-foreground'
              }`}
            >
              {selectedLabel}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
          <div className="border-b p-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 pl-8"
              />
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto p-2">
            {filteredOptions.length === 0 ? (
              <div className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
            ) : (
              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted">
                  <Checkbox
                    checked={displayAll}
                    onCheckedChange={handleSelectAllToggle}
                    aria-label={t('reports.expiration.filters.selectAllAria')}
                  />
                  <span className="text-sm">{t('reports.expiration.filters.selectAll')}</span>
                </label>
                {filteredOptions.map((option) => (
                  <label
                    key={option.value}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted"
                  >
                    <Checkbox
                      checked={displayAll || selectedSet.has(option.value)}
                      onCheckedChange={() => toggleValue(option.value)}
                    />
                    <span className="text-sm">{option.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

MultiSelectFilter.propTypes = {
  label: PropTypes.string.isRequired,
  placeholder: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      keywords: PropTypes.arrayOf(PropTypes.string),
    })
  ).isRequired,
  selectedValues: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  emptyText: PropTypes.string.isRequired,
  searchPlaceholder: PropTypes.string.isRequired,
};

const normalizeRows = (reportType, response) => {
  const payload = response?.data ?? response;
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];

  return rows
    .map((item, index) => {
      if (reportType === 'customer') {
        const customerId = toTrimmedText(item?.customer_id || item?.id) || `customer-${index}`;
        const customerName = toTrimmedText(item?.customer_name || item?.customer?.name) || '-';

        return {
          id: customerId,
          customerId,
          customerName,
          projectId: '',
          projectName: '',
          primaryName: customerName,
          secondaryName: '',
          startDate: item?.msa_start_date,
          endDate: item?.msa_end_date,
          daysToExpiry: Number(item?.days_to_expiry ?? 0),
          status: normalizeSearchText(item?.status),
        };
      }

      const customerId =
        toTrimmedText(item?.customer_id || item?.customer?.id) || `customer-${index}`;
      const projectId = toTrimmedText(item?.project_id || item?.id) || `project-${index}`;
      const customerName = toTrimmedText(item?.customer_name || item?.customer?.name) || '-';
      const projectName = toTrimmedText(item?.project_name || item?.project?.name) || '-';

      return {
        id: projectId,
        customerId,
        customerName,
        projectId,
        projectName,
        primaryName: projectName,
        secondaryName: customerName,
        startDate: item?.start_date || item?.sow_start_date,
        endDate: item?.end_date || item?.sow_end_date,
        daysToExpiry: Number(item?.days_to_expiry ?? 0),
        status: normalizeSearchText(item?.status),
      };
    })
    .sort((left, right) => left.daysToExpiry - right.daysToExpiry);
};

const buildUniqueOptions = (rows, valueKey, labelKey) =>
  Array.from(
    new Map(
      rows
        .filter((row) => row[valueKey])
        .map((row) => [
          row[valueKey],
          {
            value: row[valueKey],
            label: row[labelKey] || '-',
          },
        ])
    ).values()
  ).sort((left, right) => left.label.localeCompare(right.label));

export default function ContractExpirationReport({ reportType, title, description }) {
  const dispatch = useDispatch();
  const { t } = useTranslation('invoice-reports');
  const defaultFilters = useMemo(
    () => ({
      customerIds: [],
      projectIds: [],
      statuses: [],
    }),
    []
  );
  const [filters, setFilters] = useState({
    customerIds: [],
    projectIds: [],
    statuses: [],
  });
  const [appliedFilters, setAppliedFilters] = useState(defaultFilters);
  const [resetToken, setResetToken] = useState(0);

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

  const customerOptions = useMemo(
    () => buildUniqueOptions(rows, 'customerId', 'customerName'),
    [rows]
  );

  const projectOptions = useMemo(() => {
    if (reportType !== 'project') {
      return [];
    }

    const allowedCustomerIds = filters.customerIds.length > 0 ? new Set(filters.customerIds) : null;

    return buildUniqueOptions(
      rows.filter((row) => {
        if (!allowedCustomerIds) {
          return true;
        }

        return allowedCustomerIds.has(row.customerId);
      }),
      'projectId',
      'projectName'
    );
  }, [filters.customerIds, reportType, rows]);

  const statusOptions = useMemo(
    () =>
      EXPIRATION_STATUS_OPTIONS.map((status) => ({
        value: status,
        label: getStatusLabel(status),
      })),
    [getStatusLabel]
  );

  const selectedProjectIds = useMemo(() => {
    if (reportType !== 'project' || filters.projectIds.length === 0) {
      return [];
    }

    const allowedProjectIds = new Set(projectOptions.map((option) => option.value));
    return filters.projectIds.filter((projectId) => allowedProjectIds.has(projectId));
  }, [filters.projectIds, projectOptions, reportType]);

  const appliedSelectedProjectIds = useMemo(() => {
    if (reportType !== 'project' || appliedFilters.projectIds.length === 0) {
      return [];
    }

    const allowedCustomerIds =
      appliedFilters.customerIds.length > 0 ? new Set(appliedFilters.customerIds) : null;
    const allowedProjectIds = new Set(
      rows
        .filter((row) => {
          if (!allowedCustomerIds) {
            return true;
          }

          return allowedCustomerIds.has(row.customerId);
        })
        .map((row) => row.projectId)
        .filter(Boolean)
    );

    return appliedFilters.projectIds.filter((projectId) => allowedProjectIds.has(projectId));
  }, [appliedFilters.customerIds, appliedFilters.projectIds, reportType, rows]);

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        if (
          appliedFilters.customerIds.length > 0 &&
          !appliedFilters.customerIds.includes(row.customerId)
        ) {
          return false;
        }

        if (
          reportType === 'project' &&
          appliedSelectedProjectIds.length > 0 &&
          !appliedSelectedProjectIds.includes(row.projectId)
        ) {
          return false;
        }

        if (appliedFilters.statuses.length > 0 && !appliedFilters.statuses.includes(row.status)) {
          return false;
        }

        return true;
      }),
    [
      appliedFilters.customerIds,
      appliedFilters.statuses,
      appliedSelectedProjectIds,
      reportType,
      rows,
    ]
  );

  const hasActiveFilters =
    appliedFilters.customerIds.length > 0 ||
    appliedSelectedProjectIds.length > 0 ||
    appliedFilters.statuses.length > 0;

  const handleApplyFilters = () => {
    setAppliedFilters({
      customerIds: [...filters.customerIds],
      projectIds: [...selectedProjectIds],
      statuses: [...filters.statuses],
    });
  };

  const handleClearFilters = () => {
    setFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
    setResetToken((current) => current + 1);
  };

  const metrics = useMemo(() => {
    const expired = filteredRows.filter((row) => row.status === 'expired').length;
    const expiringSoon = filteredRows.filter((row) => row.status === 'expiring_soon').length;
    const active = filteredRows.filter((row) => row.status === 'active').length;

    return {
      total: filteredRows.length,
      expired,
      expiringSoon,
      active,
    };
  }, [filteredRows]);

  const csvData = useMemo(() => {
    const primaryColumnHeader =
      reportType === 'customer'
        ? t('reports.expiration.columns.customer')
        : t('reports.expiration.columns.project');

    return filteredRows.map((row) => ({
      [primaryColumnHeader]: row.primaryName,
      ...(reportType === 'project'
        ? { [t('reports.expiration.columns.customer')]: row.secondaryName }
        : {}),
      [t('reports.expiration.columns.startDate')]: row.startDate || '-',
      [t('reports.expiration.columns.endDate')]: row.endDate || '-',
      [t('reports.expiration.columns.daysToExpiry')]: row.daysToExpiry,
      [t('reports.expiration.columns.status')]: getStatusLabel(row.status),
    }));
  }, [filteredRows, getStatusLabel, reportType, t]);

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

      <InvoiceFilterCard
        actions={
          <>
            <Button type="button" onClick={handleApplyFilters}>
              {t('common.apply')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleClearFilters}
            >
              {t('common.clear')}
            </Button>
          </>
        }
      >
        <div
          className={`grid gap-4 ${reportType === 'project' ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}
        >
          <MultiSelectFilter
            key={`customer-${resetToken}`}
            label={t('reports.expiration.filters.customer')}
            placeholder={t('reports.expiration.filters.allCustomers')}
            options={customerOptions}
            selectedValues={filters.customerIds}
            onChange={(value) => setFilters((current) => ({ ...current, customerIds: value }))}
            emptyText={t('reports.expiration.filters.noCustomersFound')}
            searchPlaceholder={t('reports.expiration.filters.searchCustomers')}
          />
          {reportType === 'project' ? (
            <MultiSelectFilter
              key={`project-${resetToken}`}
              label={t('reports.expiration.filters.project')}
              placeholder={t('reports.expiration.filters.allProjects')}
              options={projectOptions}
              selectedValues={selectedProjectIds}
              onChange={(value) => setFilters((current) => ({ ...current, projectIds: value }))}
              emptyText={t('reports.expiration.filters.noProjectsFound')}
              searchPlaceholder={t('reports.expiration.filters.searchProjects')}
            />
          ) : null}
          <MultiSelectFilter
            key={`status-${resetToken}`}
            label={t('reports.expiration.filters.status')}
            placeholder={t('reports.expiration.filters.allStatuses')}
            options={statusOptions}
            selectedValues={filters.statuses}
            onChange={(value) => setFilters((current) => ({ ...current, statuses: value }))}
            emptyText={t('reports.expiration.filters.noStatusesFound')}
            searchPlaceholder={t('reports.expiration.filters.searchStatuses')}
          />
        </div>
      </InvoiceFilterCard>

      <ReportMetricCards items={metricItems} />
      {filteredRows.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('reports.expiration.emptyTitle')}</EmptyTitle>
            <EmptyDescription>
              {rows.length === 0 && !hasActiveFilters
                ? t('reports.expiration.emptyDescription')
                : t('reports.expiration.filteredEmptyDescription')}
            </EmptyDescription>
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
                <TableHead>{t('reports.expiration.columns.startDate')}</TableHead>
                <TableHead>{t('reports.expiration.columns.endDate')}</TableHead>
                <TableHead className="text-right">
                  {t('reports.expiration.columns.daysToExpiry')}
                </TableHead>
                <TableHead>{t('reports.expiration.columns.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.primaryName}</TableCell>
                  {reportType === 'project' ? <TableCell>{row.secondaryName}</TableCell> : null}
                  <TableCell>
                    {row.startDate ? <DateDisplay date={row.startDate} /> : '-'}
                  </TableCell>
                  <TableCell>{row.endDate ? <DateDisplay date={row.endDate} /> : '-'}</TableCell>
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
