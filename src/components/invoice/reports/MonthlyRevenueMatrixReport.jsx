import PropTypes from 'prop-types';
import { useEffect, useId, useMemo, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  ChevronsUpDown,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { BILLING_BOOK_OPTIONS } from '@/constants';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchAllProjects } from '@/redux/slices/projectSlice';
import {
  fetchPendingInvoicesReport,
  fetchProjectTotalRevenueReport,
} from '@/redux/slices/reportSlice';
import * as invoiceApi from '@/services/invoiceApiService';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { MonthSelect } from '@/components/invoice/MonthSelect';
import { ReportMetricCards } from '@/components/invoice/reports/ReportMetricCards';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { isFinanceUser, useAuth } from '@/hooks/use-auth';
import { useFilterState } from '@/hooks/useFilterState';
import { getCurrentMonthInputValue } from '@/lib/dateHelpers';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { normalizeEntityId, resolveInvoiceId } from '@/pages/invoice/shared/invoiceIdentity';
import CsvExportButton from '@/components/ui/CSVExportButton';

const MONTH_VALUE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_NAME_YEAR_PATTERN = /^([A-Za-z]+)-(\d{4})$/;
const MONTH_ABBR_TO_NUMBER = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

const buildInitialFilters = () => ({
  billingBooks: [],
  customerIds: [],
  projectIds: [],
  start_month: getCurrentMonthInputValue(),
  end_month: getCurrentMonthInputValue(),
});

const toTrimmedText = (value) => String(value ?? '').trim();
const normalizeSearchText = (value) => toTrimmedText(value).toLowerCase();

const DETAIL_MODAL_PAGE_SIZE_OPTIONS = [5, 10, 20];
const DEFAULT_DETAIL_PAGE_SIZE = 5;
const MAIN_TABLE_PAGE_SIZE_OPTIONS = [10, 25, 50];
const DEFAULT_MAIN_TABLE_PAGE_SIZE = 10;

const toFiniteNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeMonthValue = (value) => {
  const normalizedValue = toTrimmedText(value);
  return MONTH_VALUE_PATTERN.test(normalizedValue) ? normalizedValue : '';
};

const normalizeMonthKey = (value) => {
  const normalizedValue = normalizeMonthValue(value);
  if (normalizedValue) {
    return normalizedValue;
  }

  const longMonthMatch = MONTH_NAME_YEAR_PATTERN.exec(toTrimmedText(value));
  if (!longMonthMatch) {
    return '';
  }

  const [, monthName, year] = longMonthMatch;
  const monthNumber = MONTH_ABBR_TO_NUMBER[monthName.slice(0, 3).toLowerCase()];
  return monthNumber ? `${year}-${monthNumber}` : '';
};

const createMonthlyRevenueLookup = (monthlyRevenue) => {
  const lookup = new Map();

  if (!monthlyRevenue || typeof monthlyRevenue !== 'object') {
    return lookup;
  }

  Object.entries(monthlyRevenue).forEach(([monthKey, amount]) => {
    const numericAmount = toFiniteNumber(amount);

    if (!lookup.has(monthKey)) {
      lookup.set(monthKey, numericAmount);
    }

    const normalizedMonthKey = normalizeMonthKey(monthKey);
    if (normalizedMonthKey && !lookup.has(normalizedMonthKey)) {
      lookup.set(normalizedMonthKey, numericAmount);
    }
  });

  return lookup;
};

const resolveMonthlyRevenueAmount = (monthlyRevenueLookup, monthKey) => {
  if (monthlyRevenueLookup.has(monthKey)) {
    return monthlyRevenueLookup.get(monthKey) || 0;
  }

  const normalizedMonthKey = normalizeMonthKey(monthKey);
  if (normalizedMonthKey && monthlyRevenueLookup.has(normalizedMonthKey)) {
    return monthlyRevenueLookup.get(normalizedMonthKey) || 0;
  }

  return 0;
};

const createMissingMonthsLookup = (missingMonths) => {
  const lookup = new Set();

  if (!Array.isArray(missingMonths)) {
    return lookup;
  }

  missingMonths.forEach((monthValue) => {
    const normalizedValue = toTrimmedText(monthValue);
    if (!normalizedValue) {
      return;
    }

    lookup.add(normalizedValue);

    const normalizedMonthKey = normalizeMonthKey(normalizedValue);
    if (normalizedMonthKey) {
      lookup.add(normalizedMonthKey);
    }
  });

  return lookup;
};

const countMissingMonths = (missingMonths) => {
  if (!Array.isArray(missingMonths)) {
    return 0;
  }

  const normalizedMissingMonths = new Set();

  missingMonths.forEach((monthValue) => {
    const normalizedValue = toTrimmedText(monthValue);
    if (!normalizedValue) {
      return;
    }

    const normalizedMonthKey = normalizeMonthKey(normalizedValue);
    normalizedMissingMonths.add(normalizedMonthKey || normalizedValue);
  });

  return normalizedMissingMonths.size;
};

const isMonthPending = (missingMonthsLookup, monthValue) => {
  const normalizedValue = toTrimmedText(monthValue);
  const normalizedMonthKey = normalizeMonthKey(normalizedValue);

  return (
    missingMonthsLookup.has(normalizedValue) ||
    Boolean(normalizedMonthKey && missingMonthsLookup.has(normalizedMonthKey))
  );
};

const resolveMonthRange = (startMonth = '', endMonth = '') => {
  const normalizedStartMonth = normalizeMonthValue(startMonth);
  const normalizedEndMonth = normalizeMonthValue(endMonth);

  if (
    normalizedStartMonth &&
    normalizedEndMonth &&
    normalizedStartMonth.localeCompare(normalizedEndMonth) > 0
  ) {
    return {
      start_month: normalizedEndMonth,
      end_month: normalizedStartMonth,
    };
  }

  return {
    start_month: normalizedStartMonth,
    end_month: normalizedEndMonth,
  };
};

const formatMonthLabel = (value) => {
  const normalizedValue = normalizeMonthValue(value);
  if (normalizedValue) {
    const [year, month] = normalizedValue.split('-');
    return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
  }

  const longMonthMatch = MONTH_NAME_YEAR_PATTERN.exec(toTrimmedText(value));
  if (longMonthMatch) {
    const [, monthName, year] = longMonthMatch;
    return new Date(`${monthName} 1, ${year}`).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
  }

  return value || '-';
};

const createMonthTotals = (months) => Object.fromEntries(months.map((month) => [month, 0]));

const resolveMonthRangeFilters = (nextFilters, defaultInvoiceMonth) => {
  const range = resolveMonthRange(nextFilters.start_month, nextFilters.end_month);

  return {
    ...nextFilters,
    start_month: range.start_month || defaultInvoiceMonth,
    end_month: range.end_month || defaultInvoiceMonth,
  };
};

const getMonthBoundaryDates = (monthValue) => {
  const normalizedValue = normalizeMonthValue(monthValue);
  if (!normalizedValue) {
    return { startDate: '', endDate: '' };
  }

  const [year, month] = normalizedValue.split('-');
  const lastDay = new Date(Number(year), Number(month), 0).getDate();

  return {
    startDate: `${year}-${month}-01`,
    endDate: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
  };
};

const resolveCustomerIdsForPayload = (filters, customers) => {
  if (filters.customerIds.length > 0) {
    return filters.customerIds;
  }

  if (filters.billingBooks.length === 0) {
    return [];
  }

  const allowedBillingBooks = new Set(filters.billingBooks);
  return customers
    .filter((customer) => allowedBillingBooks.has(resolveCustomerBillingBook(customer)))
    .map((customer) => normalizeEntityId(customer?.id))
    .filter(Boolean);
};

const resolveProjectCustomerId = (project) =>
  normalizeEntityId(project?.customer_id) ||
  normalizeEntityId(project?.customerId) ||
  normalizeEntityId(project?.customer) ||
  normalizeEntityId(project?.customer?.id) ||
  normalizeEntityId(project?.customer?.customer_id) ||
  null;

const resolveProjectId = (project) =>
  normalizeEntityId(project?.id) ||
  normalizeEntityId(project?.project_id) ||
  normalizeEntityId(project?.projectId) ||
  null;

const resolveProjectName = (project) =>
  toTrimmedText(project?.name) ||
  toTrimmedText(project?.project_name) ||
  toTrimmedText(project?.projectName) ||
  toTrimmedText(project?.title) ||
  '';

const resolveCustomerBillingBook = (customer) =>
  toTrimmedText(customer?.billing_book) ||
  toTrimmedText(customer?.billingBook) ||
  toTrimmedText(customer?.customer?.billing_book) ||
  toTrimmedText(customer?.customer?.billingBook) ||
  '';

const resolveProjectBillingBook = (project, customerBillingBookById) =>
  toTrimmedText(project?.billing_book) ||
  toTrimmedText(project?.billingBook) ||
  toTrimmedText(project?.customer?.billing_book) ||
  toTrimmedText(project?.customer?.billingBook) ||
  customerBillingBookById.get(resolveProjectCustomerId(project)) ||
  '';

const buildProjectTotalRevenuePayload = (currency, filters, customers, includeProjectFilter) => {
  const startBoundary = getMonthBoundaryDates(filters.start_month);
  const endBoundary = getMonthBoundaryDates(filters.end_month);

  return {
    currency: currency || 'USD',
    customers: resolveCustomerIdsForPayload(filters, customers),
    project_id: includeProjectFilter && Array.isArray(filters.projectIds) ? filters.projectIds : [],
    start_date: startBoundary.startDate,
    end_date: endBoundary.endDate,
  };
};

const buildPendingInvoicesPayload = (currency, filters, customers) => {
  const startBoundary = getMonthBoundaryDates(filters.start_month);
  const endBoundary = getMonthBoundaryDates(filters.end_month);

  return {
    currency: currency || 'USD',
    customers: resolveCustomerIdsForPayload(filters, customers),
    project_id: Array.isArray(filters.projectIds) ? filters.projectIds : [],
    billing_books: Array.isArray(filters.billingBooks) ? filters.billingBooks : [],
    start_date: startBoundary.startDate,
    end_date: endBoundary.endDate,
  };
};

function RevenueValue({ amount, currency }) {
  if (currency) {
    return <CurrencyDisplay amount={amount} currency={currency} />;
  }

  return (
    <span className="font-medium">
      {amount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}
    </span>
  );
}

RevenueValue.propTypes = {
  amount: PropTypes.number.isRequired,
  currency: PropTypes.string,
};

RevenueValue.defaultProps = {
  currency: '',
};

function MultiSelectFilter({
  label,
  placeholder,
  options,
  selectedValues,
  onChange,
  emptyText = 'No options found',
  searchPlaceholder = 'Search...',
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
    if (selectedValues.length === 0) return `Select ${label}`;
    return options
      .filter((option) => selectedSet.has(option.value))
      .map((option) => option.label)
      .join(', ');
  }, [displayAll, placeholder, selectedValues.length, options, selectedSet, label]);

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

    // When user selects/deselects, they're no longer in implicit "all" state
    if (showImplicitAll) {
      setShowImplicitAll(false);
    }
    onChange(nextValues);
  };

  const handleSelectAllToggle = () => {
    if (optionValues.length === 0) return;

    if (displayAll) {
      // Deselect all - transition to explicit empty state
      setShowImplicitAll(false);
      onChange([]);
    } else {
      // Select all - transition to implicit all state
      setShowImplicitAll(true);
      onChange([]);
    }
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
                    aria-label={t('monthlyMatrix.selectAllAria')}
                  />
                  <span className="text-sm">{t('monthlyMatrix.selectAll')}</span>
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
  emptyText: PropTypes.string,
  searchPlaceholder: PropTypes.string,
};

MultiSelectFilter.defaultProps = {
  emptyText: 'No options found',
  searchPlaceholder: 'Search...',
};

const buildCustomerMatrixRows = (reportRows, monthColumns) => {
  const buckets = new Map();

  reportRows.forEach((row) => {
    const customerId = normalizeEntityId(row?.customer_id) || '__unknown_customer__';
    const customerName = toTrimmedText(row?.customer) || 'Unknown Customer';
    const billingBook = toTrimmedText(row?.billing_book) || '-';
    const monthlyRevenueLookup = createMonthlyRevenueLookup(row?.monthly_revenue || {});

    if (!buckets.has(customerId)) {
      buckets.set(customerId, {
        id: customerId,
        customerId,
        customerName,
        billingBook,
        totalRevenue: 0,
        monthTotals: createMonthTotals(monthColumns),
      });
    }

    const bucket = buckets.get(customerId);
    bucket.totalRevenue += toFiniteNumber(row?.total_revenue);
    monthColumns.forEach((month) => {
      bucket.monthTotals[month] += resolveMonthlyRevenueAmount(monthlyRevenueLookup, month);
    });
  });

  return Array.from(buckets.values()).sort((left, right) => {
    if (right.totalRevenue !== left.totalRevenue) {
      return right.totalRevenue - left.totalRevenue;
    }

    return left.customerName.localeCompare(right.customerName);
  });
};

const buildProjectMatrixRows = (reportRows, monthColumns, isPendingVariant) =>
  reportRows
    .map((row, index) => {
      const customerId = normalizeEntityId(row?.customer_id) || '__unknown_customer__';
      const projectId = normalizeEntityId(row?.project_id) || `__unknown_project__${index}`;
      const missingMonthsLookup = createMissingMonthsLookup(row?.missing_months);
      const hasTotalMissing =
        row?.total_missing !== undefined &&
        row?.total_missing !== null &&
        toTrimmedText(row?.total_missing) !== '';
      const totalMissingMonths = hasTotalMissing
        ? toFiniteNumber(row?.total_missing)
        : countMissingMonths(row?.missing_months);
      const monthlyData = isPendingVariant
        ? row?.monthly_outstanding || {}
        : row?.monthly_revenue || {};
      const monthlyRevenueLookup = createMonthlyRevenueLookup(monthlyData);

      return {
        id: `${customerId}::${projectId}`,
        customerId,
        projectId,
        customerName: toTrimmedText(row?.customer) || 'Unknown Customer',
        billingBook: toTrimmedText(row?.billing_book) || '-',
        projectName: toTrimmedText(row?.project) || 'Unknown Project',
        totalRevenue: isPendingVariant ? totalMissingMonths : toFiniteNumber(row?.total_revenue),
        totalMissingMonths,
        monthStatus: Object.fromEntries(
          monthColumns.map((month) => [month, isMonthPending(missingMonthsLookup, month)])
        ),
        monthTotals: Object.fromEntries(
          monthColumns.map((month) => [
            month,
            resolveMonthlyRevenueAmount(monthlyRevenueLookup, month),
          ])
        ),
      };
    })
    .sort((left, right) => {
      if (isPendingVariant && right.totalMissingMonths !== left.totalMissingMonths) {
        return right.totalMissingMonths - left.totalMissingMonths;
      }

      if (!isPendingVariant && right.totalRevenue !== left.totalRevenue) {
        return right.totalRevenue - left.totalRevenue;
      }

      if (left.customerName !== right.customerName) {
        return left.customerName.localeCompare(right.customerName);
      }

      return left.projectName.localeCompare(right.projectName);
    });

function PendingStatusCell({ row, month, t }) {
  const isPending = row.monthStatus?.[month];
  const Icon = isPending ? AlertCircle : CheckCircle2;
  const toneClass = isPending ? 'text-amber-600' : 'text-emerald-600';
  const label = isPending ? t('monthlyMatrix.statusPending') : t('monthlyMatrix.statusCompleted');

  return (
    <TableCell className="text-center">
      <span className={`inline-flex items-center gap-1.5 ${toneClass}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="text-xs font-medium">{label}</span>
      </span>
    </TableCell>
  );
}

PendingStatusCell.propTypes = {
  row: PropTypes.shape({
    monthStatus: PropTypes.object,
  }).isRequired,
  month: PropTypes.string.isRequired,
  t: PropTypes.func.isRequired,
};

function MonthlyMatrixTableRow({
  row,
  monthColumns,
  includeProjectFilter,
  isPendingVariant,
  reportCurrency,
  detailDialogOpen,
  detailRowKey,
  handleRowClick,
  t,
}) {
  return (
    <TableRow
      key={row.id}
      onClick={isPendingVariant ? undefined : () => handleRowClick(row)}
      role={isPendingVariant ? undefined : 'button'}
      tabIndex={isPendingVariant ? undefined : 0}
      className={isPendingVariant ? undefined : 'cursor-pointer hover:bg-muted/60'}
    >
      <TableCell className="font-medium">
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{row.customerName}</p>
          {!isPendingVariant ? (
            <p className="text-xs text-muted-foreground">Tap to view invoices</p>
          ) : null}
        </div>
      </TableCell>
      <TableCell>{row.billingBook || '-'}</TableCell>
      {includeProjectFilter ? (
        <TableCell className="font-medium">{row.projectName}</TableCell>
      ) : null}
      {monthColumns.map((month) =>
        isPendingVariant ? (
          <PendingStatusCell key={`${row.id}-${month}`} row={row} month={month} t={t} />
        ) : (
          <TableCell key={`${row.id}-${month}`} className="text-right">
            <RevenueValue amount={row.monthTotals[month] || 0} currency={reportCurrency} />
          </TableCell>
        )
      )}
      {!isPendingVariant ? (
        <TableCell className="text-right">
          <div className="flex items-center justify-end gap-2">
            <RevenueValue amount={row.totalRevenue} currency={reportCurrency} />
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${
                detailDialogOpen && detailRowKey === row.id ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </div>
        </TableCell>
      ) : null}
    </TableRow>
  );
}

MonthlyMatrixTableRow.propTypes = {
  row: PropTypes.shape({
    id: PropTypes.string.isRequired,
    customerName: PropTypes.string.isRequired,
    billingBook: PropTypes.string,
    projectName: PropTypes.string,
    monthTotals: PropTypes.object,
    totalRevenue: PropTypes.number,
  }).isRequired,
  monthColumns: PropTypes.arrayOf(PropTypes.string).isRequired,
  includeProjectFilter: PropTypes.bool.isRequired,
  isPendingVariant: PropTypes.bool.isRequired,
  reportCurrency: PropTypes.string.isRequired,
  detailDialogOpen: PropTypes.bool.isRequired,
  detailRowKey: PropTypes.string,
  handleRowClick: PropTypes.func.isRequired,
  t: PropTypes.func.isRequired,
};

MonthlyMatrixTableRow.defaultProps = {
  detailRowKey: null,
};

export function MonthlyRevenueMatrixReport({
  mode,
  title,
  description,
  reportVariant = 'project-total-revenue',
}) {
  const isPendingVariant = reportVariant === 'pending-invoices';
  const selectedCurrency = 'USD';
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation('invoice-reports');
  const initialFilters = useMemo(() => buildInitialFilters(), []);
  const { filters, setFilter, replaceFilters } = useFilterState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [detailRowKey, setDetailRowKey] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailInvoices, setDetailInvoices] = useState([]);
  const [detailMeta, setDetailMeta] = useState({ heading: '', subheading: '' });
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [detailPage, setDetailPage] = useState(1);
  const [detailPageSize, setDetailPageSize] = useState(DEFAULT_DETAIL_PAGE_SIZE);
  const [mainTablePage, setMainTablePage] = useState(1);
  const [mainTablePageSize, setMainTablePageSize] = useState(DEFAULT_MAIN_TABLE_PAGE_SIZE);
  const [detailPaginationMeta, setDetailPaginationMeta] = useState({
    total: 0,
    limit: DEFAULT_DETAIL_PAGE_SIZE,
    totalPages: 0,
  });
  const [detailRowData, setDetailRowData] = useState(null);
  const hasFetchedCustomersRef = useRef(false);
  const hasFetchedProjectsRef = useRef(false);

  const isMonthRangeInvalid = useMemo(() => {
    const normalizedStart = normalizeMonthValue(filters.start_month);
    const normalizedEnd = normalizeMonthValue(filters.end_month);
    return normalizedStart && normalizedEnd && normalizedStart.localeCompare(normalizedEnd) > 0;
  }, [filters.start_month, filters.end_month]);

  const { allCustomers, allCustomersLoading } = useSelector((state) => state.customer);
  const { allProjects, allProjectsLoading } = useSelector((state) => state.project);
  const {
    projectTotalRevenue,
    pendingInvoicesReport,
    loading: reportLoading,
    error: reportError,
  } = useSelector((state) => state.report);

  const includeProjectFilter = mode === 'project' || isPendingVariant;
  const defaultInvoiceMonth = getCurrentMonthInputValue();
  const activeFilters = useMemo(
    () => resolveMonthRangeFilters(appliedFilters, defaultInvoiceMonth),
    [appliedFilters, defaultInvoiceMonth]
  );
  const reportPayload = useMemo(
    () =>
      isPendingVariant
        ? buildPendingInvoicesPayload(selectedCurrency, activeFilters, allCustomers)
        : buildProjectTotalRevenuePayload(
            selectedCurrency,
            activeFilters,
            allCustomers,
            includeProjectFilter
          ),
    [activeFilters, allCustomers, includeProjectFilter, isPendingVariant, selectedCurrency]
  );

  // Clear any expanded detail state whenever a new report payload is used
  useEffect(() => {
    setDetailRowKey(null);
    setDetailRowData(null);
    setDetailInvoices([]);
    setDetailError('');
    setDetailMeta({ heading: '', subheading: '' });
    setDetailDialogOpen(false);
    setDetailLoading(false);
    setDetailPage(1);
    setDetailPaginationMeta({ total: 0, limit: DEFAULT_DETAIL_PAGE_SIZE, totalPages: 0 });
  }, [reportPayload]);

  const getAllowedCustomerIdsForBillingBooks = (billingBooks, customerIds) => {
    if (billingBooks.length === 0) {
      return customerIds;
    }

    const allowedBillingBooks = new Set(billingBooks);
    const allowedCustomerIds = new Set(
      allCustomers
        .filter((customer) => allowedBillingBooks.has(resolveCustomerBillingBook(customer)))
        .map((customer) => normalizeEntityId(customer?.id))
        .filter(Boolean)
    );

    return customerIds.filter((customerId) => allowedCustomerIds.has(customerId));
  };

  const getAllowedProjectIds = (billingBooks, customerIds, projectIds) => {
    if (!includeProjectFilter) {
      return [];
    }

    const allowedBillingBooks = billingBooks.length > 0 ? new Set(billingBooks) : null;
    const allowedCustomerIds = customerIds.length > 0 ? new Set(customerIds) : null;
    const customerBillingBookById = new Map(
      allCustomers.map((customer) => [
        normalizeEntityId(customer?.id),
        resolveCustomerBillingBook(customer),
      ])
    );
    const allowedProjectIds = new Set(
      allProjects
        .filter((project) => {
          const customerId = resolveProjectCustomerId(project);
          const customerBillingBook = resolveProjectBillingBook(project, customerBillingBookById);

          if (allowedBillingBooks && !allowedBillingBooks.has(customerBillingBook)) {
            return false;
          }

          if (allowedCustomerIds && !allowedCustomerIds.has(customerId)) {
            return false;
          }

          return true;
        })
        .map((project) => resolveProjectId(project))
        .filter(Boolean)
    );

    return projectIds.filter((projectId) => allowedProjectIds.has(projectId));
  };

  useEffect(() => {
    if (!hasFetchedCustomersRef.current && !allCustomers?.length) {
      dispatch(fetchAllCustomers());
      hasFetchedCustomersRef.current = true;
    }

    if (includeProjectFilter && !hasFetchedProjectsRef.current && !allProjects?.length) {
      dispatch(fetchAllProjects());
      hasFetchedProjectsRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, includeProjectFilter]);

  useEffect(() => {
    if (isPendingVariant) {
      dispatch(fetchPendingInvoicesReport(reportPayload));
    } else {
      dispatch(fetchProjectTotalRevenueReport(reportPayload));
    }
  }, [dispatch, isPendingVariant, reportPayload, reportVariant]);

  const billingBookOptions = useMemo(() => {
    const customerBillingBooks = allCustomers
      .map((customer) => resolveCustomerBillingBook(customer))
      .filter(Boolean);

    return Array.from(
      new Set([...BILLING_BOOK_OPTIONS.map((option) => option.value), ...customerBillingBooks])
    ).map((billingBook) => ({
      value: billingBook,
      label: billingBook,
    }));
  }, [allCustomers]);

  const customerOptions = useMemo(() => {
    const allowedBillingBooks =
      filters.billingBooks.length > 0 ? new Set(filters.billingBooks) : null;

    return allCustomers
      .filter((customer) => {
        if (!allowedBillingBooks) {
          return true;
        }

        return allowedBillingBooks.has(resolveCustomerBillingBook(customer));
      })
      .map((customer) => ({
        value: normalizeEntityId(customer?.id),
        label: toTrimmedText(customer?.name) || 'Unknown Customer',
      }))
      .filter((option) => option.value);
  }, [allCustomers, filters.billingBooks]);

  const projectOptions = useMemo(() => {
    if (!includeProjectFilter) {
      return [];
    }

    const allowedBillingBooks =
      filters.billingBooks.length > 0 ? new Set(filters.billingBooks) : null;
    const allowedCustomerIds = filters.customerIds.length > 0 ? new Set(filters.customerIds) : null;
    const customerBillingBookById = new Map(
      allCustomers.map((customer) => [
        normalizeEntityId(customer?.id),
        resolveCustomerBillingBook(customer),
      ])
    );

    return allProjects
      .filter((project) => {
        const customerId = resolveProjectCustomerId(project);
        const customerBillingBook = resolveProjectBillingBook(project, customerBillingBookById);

        if (allowedBillingBooks && !allowedBillingBooks.has(customerBillingBook)) {
          return false;
        }

        if (allowedCustomerIds && !allowedCustomerIds.has(customerId)) {
          return false;
        }

        return true;
      })
      .map((project) => ({
        value: resolveProjectId(project),
        label: resolveProjectName(project) || 'Unknown Project',
      }))
      .filter((option) => option.value);
  }, [allCustomers, filters.billingBooks, filters.customerIds, includeProjectFilter, allProjects]);

  const responsePayload = isPendingVariant ? pendingInvoicesReport : projectTotalRevenue;
  const monthColumns = useMemo(
    () => (Array.isArray(responsePayload?.months) ? responsePayload.months : []),
    [responsePayload]
  );
  const reportRows = useMemo(
    () => (Array.isArray(responsePayload?.rows) ? responsePayload.rows : []),
    [responsePayload]
  );

  const rows = useMemo(() => {
    if (mode === 'customer') {
      return buildCustomerMatrixRows(reportRows, monthColumns);
    }

    return buildProjectMatrixRows(reportRows, monthColumns, isPendingVariant);
  }, [isPendingVariant, mode, monthColumns, reportRows]);

  const totalRevenue = rows.reduce((sum, row) => sum + row.totalRevenue, 0);

  const mainTablePagination = useMemo(() => {
    const pageSize = mainTablePageSize || DEFAULT_MAIN_TABLE_PAGE_SIZE;
    const totalCount = rows.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const currentPage = Math.min(mainTablePage, totalPages);
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;

    return {
      pageSize,
      totalCount,
      totalPages,
      currentPage,
      paginatedRows: rows.slice(startIndex, endIndex),
    };
  }, [mainTablePage, mainTablePageSize, rows]);

  useEffect(() => {
    setMainTablePage((current) => (current === 1 ? current : 1));
  }, [rows]);

  useEffect(() => {
    setMainTablePage((current) => {
      const clampedPage = Math.min(Math.max(1, current), mainTablePagination.totalPages);
      return current === clampedPage ? current : clampedPage;
    });
  }, [mainTablePagination.totalPages]);

  const handleMainTablePageSizeChange = (nextSize) => {
    setMainTablePageSize(Number(nextSize) || DEFAULT_MAIN_TABLE_PAGE_SIZE);
    setMainTablePage(1);
  };

  const goToFirstMainTablePage = () => setMainTablePage(1);
  const goToLastMainTablePage = () => setMainTablePage(mainTablePagination.totalPages);
  const goToPreviousMainTablePage = () =>
    setMainTablePage(Math.max(1, mainTablePagination.currentPage - 1));
  const goToNextMainTablePage = () =>
    setMainTablePage(Math.min(mainTablePagination.totalPages, mainTablePagination.currentPage + 1));

  const mainTableRangeStart =
    mainTablePagination.totalCount === 0
      ? 0
      : (mainTablePagination.currentPage - 1) * mainTablePagination.pageSize + 1;
  const mainTableRangeEnd = Math.min(
    mainTablePagination.totalCount,
    mainTablePagination.currentPage * mainTablePagination.pageSize
  );
  const isFirstMainTablePage = mainTablePagination.currentPage === 1;
  const isLastMainTablePage = mainTablePagination.currentPage === mainTablePagination.totalPages;
  const reportCurrency = useMemo(() => {
    const dataCurrency = toTrimmedText(responsePayload?.currency);
    if (dataCurrency) {
      return dataCurrency;
    }

    const rowCurrencies = Array.from(
      new Set(reportRows.map((row) => toTrimmedText(row?.display_currency)).filter(Boolean))
    );
    return rowCurrencies[0] || selectedCurrency || '';
  }, [reportRows, responsePayload, selectedCurrency]);

  const loading =
    reportLoading || allCustomersLoading || (includeProjectFilter && allProjectsLoading);

  const summaryMetricItems = useMemo(() => {
    const items = [];

    if (!isPendingVariant) {
      items.push({
        label: t('monthlyMatrix.totalRevenue'),
        value: <RevenueValue amount={totalRevenue} currency={reportCurrency} />,
        helperText: reportCurrency
          ? t('monthlyMatrix.allAmountsIn', { currency: reportCurrency })
          : t('monthlyMatrix.mixedCurrencies'),
      });
    }

    items.push(
      {
        label: includeProjectFilter
          ? t('monthlyMatrix.projectsShown')
          : t('monthlyMatrix.customersShown'),
        value: rows.length,
        helperText: t('monthlyMatrix.rowsIncluded', { count: reportRows.length }),
      },
      {
        label: t('monthlyMatrix.monthRange'),
        value:
          monthColumns.length > 0
            ? `${formatMonthLabel(monthColumns[0])} - ${formatMonthLabel(
                monthColumns[monthColumns.length - 1]
              )}`
            : '-',
      }
    );

    return items;
  }, [
    includeProjectFilter,
    isPendingVariant,
    monthColumns,
    reportCurrency,
    reportRows.length,
    rows.length,
    t,
    totalRevenue,
  ]);

  const handleApplyFilters = () => {
    setAppliedFilters(resolveMonthRangeFilters(filters, defaultInvoiceMonth));
  };

  const handleClearFilters = () => {
    const nextFilters = resolveMonthRangeFilters(
      {
        ...initialFilters,
        projectIds: includeProjectFilter ? [] : initialFilters.projectIds,
      },
      defaultInvoiceMonth
    );
    replaceFilters(nextFilters);
    setAppliedFilters(nextFilters);
  };

  useEffect(() => {
    if (!includeProjectFilter && filters.projectIds.length > 0) {
      setFilter('projectIds', []);
    }
  }, [filters.projectIds, includeProjectFilter, setFilter]);

  const handleRowClick = async (row) => {
    if (isPendingVariant) {
      return;
    }

    const rowKey = row.id;

    // Toggle off if the same row is clicked again and not currently loading
    if (detailDialogOpen && detailRowKey === rowKey && !detailLoading) {
      setDetailDialogOpen(false);
      setDetailRowKey(null);
      setDetailRowData(null);
      setDetailInvoices([]);
      setDetailError('');
      setDetailMeta({ heading: '', subheading: '' });
      setDetailPaginationMeta({ total: 0, limit: DEFAULT_DETAIL_PAGE_SIZE, totalPages: 0 });
      return;
    }

    // Validate that we have real entity IDs, not placeholders
    const isCustomerMode = mode === 'customer';
    const hasValidCustomerId = row.customerId && !row.customerId.startsWith('__unknown_');
    const hasValidProjectId =
      !isCustomerMode && row.projectId && !row.projectId.startsWith('__unknown_');

    if (!hasValidCustomerId || (!isCustomerMode && !hasValidProjectId)) {
      setDetailError(
        'Cannot view invoices: customer or project information is missing from the report.'
      );
      setDetailDialogOpen(true);
      return;
    }

    const startBoundary = getMonthBoundaryDates(activeFilters.start_month);
    const endBoundary = getMonthBoundaryDates(activeFilters.end_month);

    const monthRangeLabel =
      activeFilters.start_month && activeFilters.end_month
        ? `${formatMonthLabel(activeFilters.start_month)} - ${formatMonthLabel(
            activeFilters.end_month
          )}`
        : '';

    setDetailRowKey(rowKey);
    setDetailRowData({
      ...row,
      isCustomerMode,
      startBoundary,
      endBoundary,
    });
    setDetailDialogOpen(true);
    setDetailPage(1);
    const invoiceLabel = isPendingVariant
      ? t('monthlyMatrix.pendingInvoicesLabel')
      : t('monthlyMatrix.invoicesLabel');
    setDetailMeta({
      heading: isCustomerMode
        ? `${invoiceLabel} for ${row.customerName}`
        : `${invoiceLabel} for ${row.customerName} / ${row.projectName}`,
      subheading: monthRangeLabel ? `Month range: ${monthRangeLabel}` : '',
    });
  };

  const handleDetailDialogOpenChange = (open) => {
    if (!open) {
      setDetailDialogOpen(false);
      setDetailRowKey(null);
      setDetailRowData(null);
      setDetailInvoices([]);
      setDetailError('');
      setDetailMeta({ heading: '', subheading: '' });
      setDetailLoading(false);
      setDetailPage(1);
      setDetailPaginationMeta({ total: 0, limit: DEFAULT_DETAIL_PAGE_SIZE, totalPages: 0 });
    }
  };

  const handleDetailPageSizeChange = (nextSize) => {
    setDetailPageSize(Number(nextSize) || DEFAULT_DETAIL_PAGE_SIZE);
    setDetailPage(1);
  };

  // Fetch invoices for the detail modal when row data or pagination params change
  useEffect(() => {
    if (!detailRowData) {
      return;
    }

    // Safety check: don't fetch if IDs are placeholders
    if (
      detailRowData.customerId?.startsWith('__unknown_') ||
      (!detailRowData.isCustomerMode && detailRowData.projectId?.startsWith('__unknown_'))
    ) {
      setDetailLoading(false);
      setDetailError('Cannot load invoices: customer or project information is incomplete.');
      return;
    }

    const fetchDetailInvoices = async () => {
      setDetailLoading(true);
      setDetailError('');
      setDetailInvoices([]);

      try {
        const effectivePageSize = detailPageSize || DEFAULT_DETAIL_PAGE_SIZE;
        const params = {
          customer_id: detailRowData.customerId,
          page: detailPage,
          limit: effectivePageSize,
          sort: '-invoice_date',
        };

        if (detailRowData.startBoundary?.startDate) {
          params.service_date_from = detailRowData.startBoundary.startDate;
        }

        if (detailRowData.endBoundary?.endDate) {
          params.service_date_to = detailRowData.endBoundary.endDate;
        }

        if (!detailRowData.isCustomerMode && detailRowData.projectId) {
          params.project_id = detailRowData.projectId;
        }

        if (isPendingVariant) {
          params.status = 'open';
        }

        const response = await invoiceApi.getInvoices(params);
        const invoices = Array.isArray(response?.data) ? response.data : [];
        const pagination = response?.pagination || {};

        setDetailInvoices(invoices);
        setDetailPaginationMeta({
          total: pagination.total || 0,
          limit: pagination.limit || effectivePageSize,
          totalPages:
            pagination.totalPages ||
            Math.ceil((pagination.total || 0) / (pagination.limit || effectivePageSize)),
        });
      } catch (error) {
        setDetailError(getErrorMessage(error, 'Failed to load invoices for the selection'));
        setDetailInvoices([]);
        setDetailPaginationMeta({ total: 0, limit: DEFAULT_DETAIL_PAGE_SIZE, totalPages: 0 });
      } finally {
        setDetailLoading(false);
      }
    };

    fetchDetailInvoices();
  }, [detailRowData, detailPage, detailPageSize, isPendingVariant]);

  useEffect(() => {
    if (detailPaginationMeta.total === 0) {
      setDetailPage(1);
      return;
    }

    setDetailPage((current) => {
      const maxPage = Math.max(1, detailPaginationMeta.totalPages);
      return Math.min(current, maxPage);
    });
  }, [detailPaginationMeta.total, detailPaginationMeta.totalPages]);

  const csvData = useMemo(() => {
    if (!Array.isArray(rows) || rows.length === 0) {
      return [];
    }

    const monthLabels = monthColumns.map((month) => formatMonthLabel(month));
    const formatCsvAmount = (value) => {
      const amount = Number.isFinite(value) ? value : 0;
      const formatted = amount.toFixed(2);
      return formatted;
    };

    return rows.map((row) => {
      const record = {
        Customer: row.customerName,
        'Billing Book': row.billingBook || '-',
      };

      if (includeProjectFilter && row.projectName) {
        record.Project = row.projectName;
      }

      monthColumns.forEach((month, index) => {
        const label = monthLabels[index] || month;
        if (isPendingVariant) {
          record[label] = row.monthStatus?.[month]
            ? t('monthlyMatrix.statusPending')
            : t('monthlyMatrix.statusCompleted');
        } else {
          const amount = row.monthTotals?.[month] ?? 0;
          record[label] = formatCsvAmount(amount);
        }
      });

      if (!isPendingVariant) {
        record[t('monthlyMatrix.totalRevenueLabel')] = formatCsvAmount(row.totalRevenue);
      }

      return record;
    });
  }, [rows, monthColumns, includeProjectFilter, isPendingVariant, t]);

  const excelCurrencyColumns = useMemo(() => {
    if (isPendingVariant) {
      return [];
    }

    return [
      ...monthColumns.map((month) => formatMonthLabel(month)),
      t('monthlyMatrix.totalRevenueLabel'),
    ];
  }, [isPendingVariant, monthColumns, t]);

  const detailPagination = useMemo(() => {
    const pageSize = detailPageSize || DEFAULT_DETAIL_PAGE_SIZE;
    const totalPages = detailPaginationMeta.totalPages || 1;
    const currentPage = Math.min(detailPage, totalPages);

    return {
      currentPage,
      totalPages,
      paginatedInvoices: detailInvoices,
      pageSize,
      totalCount: detailPaginationMeta.total || 0,
    };
  }, [detailInvoices, detailPage, detailPageSize, detailPaginationMeta]);

  const detailRangeStart =
    detailPagination.totalCount === 0
      ? 0
      : (detailPagination.currentPage - 1) * detailPagination.pageSize + 1;
  const detailRangeEnd = Math.min(
    detailPagination.totalCount,
    detailPagination.currentPage * detailPagination.pageSize
  );
  const showDetailPagination = !detailLoading && !detailError && detailPagination.totalCount > 0;
  const isFirstDetailPage = detailPagination.currentPage === 1;
  const isLastDetailPage = detailPagination.currentPage === detailPagination.totalPages;

  const goToFirstDetailPage = () => setDetailPage(1);
  const goToLastDetailPage = () => setDetailPage(detailPagination.totalPages);
  const goToPreviousDetailPage = () => setDetailPage((current) => Math.max(1, current - 1));
  const goToNextDetailPage = () =>
    setDetailPage((current) => Math.min(detailPagination.totalPages, current + 1));

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-[28rem] w-full" />
      </section>
    );
  }

  const emptyDescription = isPendingVariant
    ? t('monthlyMatrix.emptyDescriptionPendingInvoices')
    : includeProjectFilter
      ? t('monthlyMatrix.emptyDescriptionProject')
      : t('monthlyMatrix.emptyDescriptionCustomer');

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={title}
        description={description}
        backHref="/invoice-reports"
        backLabel={t('common.backToReports')}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <CsvExportButton
              data={csvData}
              filename={
                isPendingVariant
                  ? 'pending_invoice_report.csv'
                  : `${mode}_monthly_revenue_matrix_report.csv`
              }
              currency={reportCurrency}
              excelOptions={{ currencyColumns: excelCurrencyColumns }}
            />
          </div>
        }
      />

      <InvoiceFilterCard
        actions={
          <>
            <Button onClick={handleApplyFilters} disabled={isMonthRangeInvalid}>
              {t('common.apply')}
            </Button>
            <Button variant="outline" onClick={handleClearFilters}>
              {t('common.clear')}
            </Button>
          </>
        }
      >
        <div
          className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
            includeProjectFilter ? 'xl:grid-cols-5' : 'xl:grid-cols-4'
          }`}
        >
          <MultiSelectFilter
            label={t('monthlyMatrix.billingBook')}
            placeholder={t('monthlyMatrix.allBillingBooks')}
            options={billingBookOptions}
            selectedValues={filters.billingBooks}
            searchPlaceholder={t('monthlyMatrix.searchBillingBooks')}
            onChange={(value) => {
              const nextCustomerIds = getAllowedCustomerIdsForBillingBooks(
                value,
                filters.customerIds
              );
              const nextProjectIds = getAllowedProjectIds(
                value,
                nextCustomerIds,
                filters.projectIds
              );
              setFilter('billingBooks', value);
              setFilter('customerIds', nextCustomerIds);
              if (includeProjectFilter) {
                setFilter('projectIds', nextProjectIds);
              }
            }}
          />

          <MultiSelectFilter
            label={t('monthlyMatrix.customer')}
            placeholder={t('monthlyMatrix.allCustomers')}
            options={customerOptions}
            selectedValues={filters.customerIds}
            searchPlaceholder={t('monthlyMatrix.searchCustomers')}
            onChange={(value) => {
              const nextProjectIds = getAllowedProjectIds(
                filters.billingBooks,
                value,
                filters.projectIds
              );
              setFilter('customerIds', value);
              if (includeProjectFilter) {
                setFilter('projectIds', nextProjectIds);
              }
            }}
            emptyText={t('monthlyMatrix.noCustomersFound')}
          />

          {includeProjectFilter ? (
            <MultiSelectFilter
              label={t('monthlyMatrix.project')}
              placeholder={t('monthlyMatrix.allProjects')}
              options={projectOptions}
              selectedValues={filters.projectIds}
              searchPlaceholder={t('monthlyMatrix.searchProjects')}
              onChange={(value) => setFilter('projectIds', value)}
              emptyText={t('monthlyMatrix.noProjectsFound')}
            />
          ) : null}

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('monthlyMatrix.fromMonth')}</label>
            <MonthSelect
              value={filters.start_month}
              onChange={(value) => setFilter('start_month', value)}
              invalid={isMonthRangeInvalid}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('monthlyMatrix.toMonth')}</label>
            <MonthSelect
              value={filters.end_month}
              onChange={(value) => setFilter('end_month', value)}
              invalid={isMonthRangeInvalid}
            />
          </div>

          {isMonthRangeInvalid ? (
            <p className="col-span-full text-sm text-red-600">
              {t('monthlyMatrix.invalidMonthRange')}
            </p>
          ) : null}
        </div>
      </InvoiceFilterCard>

      {reportError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {isPendingVariant
            ? t('monthlyMatrix.loadErrorPendingInvoices')
            : t('monthlyMatrix.loadError')}
        </div>
      ) : null}

      <ReportMetricCards items={summaryMetricItems} />

      {rows.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>
              {isPendingVariant
                ? t('monthlyMatrix.emptyTitlePendingInvoices')
                : t('monthlyMatrix.emptyTitle')}
            </EmptyTitle>
            <EmptyDescription>{emptyDescription}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('monthlyMatrix.customer')}</TableHead>
                  <TableHead>{t('monthlyMatrix.billingBookLabel')}</TableHead>
                  {includeProjectFilter ? (
                    <TableHead>{t('monthlyMatrix.project')}</TableHead>
                  ) : null}
                  {monthColumns.map((month) => (
                    <TableHead
                      key={month}
                      className={`whitespace-nowrap ${
                        isPendingVariant ? 'text-center' : 'text-right'
                      }`}
                    >
                      {formatMonthLabel(month)}
                    </TableHead>
                  ))}
                  {!isPendingVariant ? (
                    <TableHead className="text-right">
                      {t('monthlyMatrix.totalRevenueLabel')}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {mainTablePagination.paginatedRows.map((row) => (
                  <MonthlyMatrixTableRow
                    key={row.id}
                    row={row}
                    monthColumns={monthColumns}
                    includeProjectFilter={includeProjectFilter}
                    isPendingVariant={isPendingVariant}
                    reportCurrency={reportCurrency}
                    detailDialogOpen={detailDialogOpen}
                    detailRowKey={detailRowKey}
                    handleRowClick={handleRowClick}
                    t={t}
                  />
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col gap-3 border-t border-border/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:gap-4">
              <p>
                {t('monthlyMatrix.showingRows', {
                  start: mainTableRangeStart,
                  end: mainTableRangeEnd,
                  total: mainTablePagination.totalCount,
                })}
              </p>
              <div className="flex items-center gap-2">
                <span className="whitespace-nowrap">{t('monthlyMatrix.rowsPerPage')}</span>
                <Select
                  value={mainTablePagination.pageSize.toString()}
                  onValueChange={handleMainTablePageSizeChange}
                >
                  <SelectTrigger className="h-8 w-[72px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MAIN_TABLE_PAGE_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={size.toString()}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={goToFirstMainTablePage}
                disabled={isFirstMainTablePage}
                aria-label={t('monthlyMatrix.goToFirstPage')}
              >
                <ChevronsLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={goToPreviousMainTablePage}
                disabled={isFirstMainTablePage}
                aria-label={t('monthlyMatrix.goToPreviousPage')}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-muted-foreground">
                {t('monthlyMatrix.pageOf', {
                  page: mainTablePagination.currentPage,
                  totalPages: mainTablePagination.totalPages,
                })}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={goToNextMainTablePage}
                disabled={isLastMainTablePage}
                aria-label={t('monthlyMatrix.goToNextPage')}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={goToLastMainTablePage}
                disabled={isLastMainTablePage}
                aria-label={t('monthlyMatrix.goToLastPage')}
              >
                <ChevronsRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={detailDialogOpen} onOpenChange={handleDetailDialogOpenChange}>
        <DialogContent
          className="max-w-4xl p-0"
          bodyClassName="flex h-full flex-col gap-5 p-5 sm:p-6"
        >
          <DialogHeader className="space-y-1.5">
            <DialogTitle>{detailMeta.heading || 'Invoice Details'}</DialogTitle>
            {detailMeta.subheading ? (
              <DialogDescription>{detailMeta.subheading}</DialogDescription>
            ) : null}
          </DialogHeader>

          <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
            {detailLoading ? (
              <div className="rounded-md border bg-background">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell>
                          <Skeleton className="h-4 w-32 bg-secondary" />
                        </TableCell>
                        <TableCell>
                          <Skeleton className="h-4 w-24 bg-secondary" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Skeleton className="ml-auto h-4 w-24 bg-secondary" />
                        </TableCell>
                        <TableCell>
                          <Skeleton className="h-6 w-20 rounded-full bg-secondary" />
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}

            {detailError ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                {detailError}
              </div>
            ) : null}

            {!detailLoading && !detailError && detailInvoices.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No invoices match the selected customer/project and month range.
              </p>
            ) : null}

            {showDetailPagination ? (
              <div className="rounded-md border bg-background">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailPagination.paginatedInvoices.map((invoice, index) => {
                        const invoiceId = resolveInvoiceId(invoice);

                        return (
                          <TableRow key={invoiceId || `invoice-${index}`}>
                            <TableCell className="font-medium">
                              {invoiceId && isFinanceUser(user) ? (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/invoices/${invoiceId}`)}
                                  className="font-medium text-az-primary hover:underline"
                                >
                                  {invoice.invoice_number || invoiceId}
                                </button>
                              ) : (
                                invoice.invoice_number || '-'
                              )}
                            </TableCell>
                            <TableCell>
                              <DateDisplay date={invoice.invoice_date} />
                            </TableCell>
                            <TableCell className="text-right">
                              <CurrencyDisplay
                                amount={invoice.total_amount ?? invoice.total_invoice_value ?? 0}
                                currency={invoice.currency || reportCurrency}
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
                </div>
              </div>
            ) : null}

            {showDetailPagination ? (
              <DialogFooter className="mt-4 flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:gap-4">
                  <p>
                    Showing <span className="font-medium text-foreground">{detailRangeStart}</span>
                    {' - '}
                    <span className="font-medium text-foreground">{detailRangeEnd}</span> of{' '}
                    <span className="font-medium text-foreground">
                      {detailPagination.totalCount}
                    </span>{' '}
                    invoices
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap">Rows per page:</span>
                    <Select
                      value={detailPagination.pageSize.toString()}
                      onValueChange={handleDetailPageSizeChange}
                    >
                      <SelectTrigger className="h-8 w-[72px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DETAIL_MODAL_PAGE_SIZE_OPTIONS.map((size) => (
                          <SelectItem key={size} value={size.toString()}>
                            {size}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={goToFirstDetailPage}
                    disabled={isFirstDetailPage}
                    aria-label="Go to first page"
                  >
                    <ChevronsLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={goToPreviousDetailPage}
                    disabled={isFirstDetailPage}
                    aria-label="Go to previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {detailPagination.currentPage} of {detailPagination.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={goToNextDetailPage}
                    disabled={isLastDetailPage}
                    aria-label="Go to next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={goToLastDetailPage}
                    disabled={isLastDetailPage}
                    aria-label="Go to last page"
                  >
                    <ChevronsRight className="h-4 w-4" />
                  </Button>
                </div>
              </DialogFooter>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

MonthlyRevenueMatrixReport.propTypes = {
  mode: PropTypes.oneOf(['customer', 'project']).isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  reportVariant: PropTypes.oneOf(['project-total-revenue', 'pending-invoices']),
};

MonthlyRevenueMatrixReport.defaultProps = {
  reportVariant: 'project-total-revenue',
};
