import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronsUpDown, Download, Loader2, Search, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';

import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { BILLING_BOOK_OPTIONS } from '@/constants';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { getReceivablesOverdueReport } from '@/services/invoiceApiService';
import { DataTablePagination } from '@/components/ui/pagination';
import { downloadCsv, downloadExcel, generateCsv } from '@/utils/csvHelper';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { resolveInvoiceId } from '../shared/invoiceIdentity';
import { isFinanceUser, useAuth } from '@/hooks/use-auth';

const normalizeSearchText = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();
const resolveCustomerBillingBook = (customer) =>
  String(
    customer?.billing_book ??
      customer?.billingBook ??
      customer?.customer?.billing_book ??
      customer?.customer?.billingBook ??
      ''
  ).trim();
const createInitialFilters = () => ({
  customerIds: [],
  billingBooks: [],
  overdueBucket: '',
});

const applyBillingBookFilter = (currentFilters, billingBooks, customerOptions) => {
  if (billingBooks.length === 0) {
    return { ...currentFilters, billingBooks };
  }

  const allowedBillingBooks = new Set(billingBooks);
  const nextCustomerIds = currentFilters.customerIds.filter((customerId) => {
    const customer = customerOptions.find((option) => option.value === customerId);
    return customer ? allowedBillingBooks.has(customer.billingBook) : false;
  });

  return {
    ...currentFilters,
    billingBooks,
    customerIds: nextCustomerIds,
  };
};

const buildReceivablesQueryParams = (filters, page, limit) => {
  const params = {
    customers: filters.customerIds,
    billing_books: filters.billingBooks,
  };

  if (filters.overdueBucket) {
    params.overdue_bucket = filters.overdueBucket;
  }

  if (page != null) {
    const normalizedPage = Number(page);
    if (Number.isFinite(normalizedPage) && normalizedPage > 0) {
      params.page = normalizedPage;
    }
  }

  if (limit != null) {
    const normalizedLimit = Number(limit);
    if (Number.isFinite(normalizedLimit) && normalizedLimit > 0) {
      params.limit = normalizedLimit;
    }
  }

  return params;
};

const OVERDUE_BUCKET_OPTIONS = [
  { value: 'over_60', labelKey: 'receivables.overdueBucketOver60' },
  { value: '30_to_60', labelKey: 'receivables.overdueBucket30To60' },
  { value: 'under_30', labelKey: 'receivables.overdueBucketUnder30' },
];

const formatAmountForCsv = (value) => {
  const numericValue = typeof value === 'number' ? value : Number(value);
  const safeValue = Number.isFinite(numericValue) ? numericValue : 0;
  return safeValue.toFixed(2);
};

const csvData = (overdueRows) => {
  const rows = Array.isArray(overdueRows) ? overdueRows : [];

  return rows.map((row) => ({
    'Invoice #': row.invoice_no || row.invoice_number || 'N/A',
    'Invoice Date': row.invoice_date || 'N/A',
    Customer: row.customer || row.customer_name || 'N/A',
    Project: row.project || row.project_name || row.project_title || '-',
    Amount: formatAmountForCsv(row.amount ?? row.total_amount ?? 0),
    Outstanding: formatAmountForCsv(row.outstanding ?? row.outstanding_amount ?? 0),
    Currency: row.currency,
    'Credit Period': row.credit_period ?? row.credit_days ?? 0,
    'Due Date': row.due_date || 'N/A',
    'Overdue By': row.overdue_by ?? row.overdue_days ?? row.days_overdue ?? 0,
  }));
};

const DEFAULT_PAGE_SIZE = 25;
const DEFAULT_PAGINATION_STATE = {
  page: 1,
  limit: DEFAULT_PAGE_SIZE,
  total: 0,
  totalPages: 1,
};

const parsePositiveNumber = (value) => {
  const normalized = Number(value);
  return Number.isFinite(normalized) && normalized > 0 ? normalized : null;
};

const columnHelper = createColumnHelper();

const selectValuePropType = PropTypes.oneOfType([PropTypes.number, PropTypes.string]);

const getMultiSelectLabelClassName = (displayAll, selectedCount) => {
  const toneClassName =
    displayAll || selectedCount > 0 ? 'text-foreground' : 'text-muted-foreground';
  return `truncate text-left ${toneClassName}`;
};

const resolveOverdueInvoiceRows = (response) => {
  if (Array.isArray(response?.data?.overdue_invoices)) {
    return response.data.overdue_invoices;
  }

  if (Array.isArray(response?.data)) {
    return response.data;
  }

  return [];
};

const getOverdueRowCurrency = (row) =>
  row.currency || row.currency_code || row.currencyCode || 'USD';

const renderInvoiceNumberCell = ({ row }, navigate, user) => {
  const invoiceId = resolveInvoiceId(row.original);
  const label = row.original.invoice_no || row.original.invoice_number || '-';

  if (invoiceId && isFinanceUser(user)) {
    return (
      <button
        type="button"
        onClick={() => navigate(`/invoices/${invoiceId}`)}
        className="font-medium text-az-primary hover:underline"
      >
        {label}
      </button>
    );
  }

  return <span className="font-medium">{label}</span>;
};

const renderInvoiceDateCell = ({ row }) => {
  const value = row.original.invoice_date || row.original.invoiceDate;
  return value ? <DateDisplay date={value} /> : '-';
};

const renderCustomerCell = ({ row }) => (
  <span className="text-muted-foreground">
    {row.original.customer || row.original.customer_name || row.original.customerName || '-'}
  </span>
);

const renderProjectCell = ({ row }) => (
  <span className="text-muted-foreground">
    {row.original.project || row.original.project_name || row.original.project_title || '-'}
  </span>
);

const renderAmountCell = ({ row }) => (
  <CurrencyDisplay
    amount={Number(row.original.amount ?? row.original.total_amount ?? 0)}
    currency={getOverdueRowCurrency(row.original)}
  />
);

const renderOutstandingCell = ({ row }) => (
  <CurrencyDisplay
    amount={Number(row.original.outstanding ?? row.original.outstanding_amount ?? 0)}
    currency={getOverdueRowCurrency(row.original)}
  />
);

const renderCreditPeriodCell = ({ row }) =>
  row.original.credit_period ?? row.original.credit_days ?? '-';

const renderDueDateCell = ({ row }) => {
  const due = row.original.due_date || row.original.dueDate;
  return due ? <DateDisplay date={due} /> : '-';
};

const renderDaysOverdueCell = ({ row }) =>
  row.original.overdue_by ?? row.original.overdue_days ?? row.original.days_overdue ?? 0;

const createReceivablesOverdueColumns = ({ navigate, user }) => [
  columnHelper.display({
    id: 'invoice_no',
    header: 'Invoice #',
    cell: (context) => renderInvoiceNumberCell(context, navigate, user),
  }),
  columnHelper.display({
    id: 'invoiceDate',
    header: 'Invoice Date',
    cell: renderInvoiceDateCell,
  }),
  columnHelper.display({
    id: 'customer',
    header: 'Customer',
    cell: renderCustomerCell,
  }),
  columnHelper.display({
    id: 'project',
    header: 'Project',
    cell: renderProjectCell,
  }),
  columnHelper.display({
    id: 'amount',
    header: 'Amount',
    meta: { headerClassName: 'text-right', cellClassName: 'text-right' },
    cell: renderAmountCell,
  }),
  columnHelper.display({
    id: 'outstanding',
    header: 'Outstanding',
    meta: { headerClassName: 'text-right', cellClassName: 'text-right' },
    cell: renderOutstandingCell,
  }),
  columnHelper.display({
    id: 'creditPeriod',
    header: 'Credit Period',
    meta: { headerClassName: 'text-right', cellClassName: 'text-right' },
    cell: renderCreditPeriodCell,
  }),
  columnHelper.display({
    id: 'dueDate',
    header: 'Due Date',
    cell: renderDueDateCell,
  }),
  columnHelper.display({
    id: 'daysOverdue',
    header: 'Overdue By',
    meta: { headerClassName: 'text-right', cellClassName: 'text-right' },
    cell: renderDaysOverdueCell,
  }),
];

function MultiSelectFilter({
  label,
  placeholder,
  options,
  selectedValues,
  onChange,
  emptyText = 'No options found',
  searchPlaceholder = 'Search...',
}) {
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
    } else {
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
      <label className="text-sm font-medium">{label}</label>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-expanded={open}
            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className={getMultiSelectLabelClassName(displayAll, selectedValues.length)}>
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
                    aria-label="Select all options"
                  />
                  <span className="text-sm">Select All</span>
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
  emptyText: PropTypes.string,
  label: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      keywords: PropTypes.arrayOf(PropTypes.string),
      label: PropTypes.string.isRequired,
      value: selectValuePropType.isRequired,
    })
  ).isRequired,
  placeholder: PropTypes.string.isRequired,
  searchPlaceholder: PropTypes.string,
  selectedValues: PropTypes.arrayOf(selectValuePropType).isRequired,
};

export default function ReceivablesOverdueReport() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation('invoice-reports');
  const { allCustomers } = useSelector((state) => state.customer);
  const [draftFilters, setDraftFilters] = useState(createInitialFilters);
  const [appliedFilters, setAppliedFilters] = useState(createInitialFilters);
  const [data, setData] = useState([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [pagination, setPagination] = useState(DEFAULT_PAGINATION_STATE);
  const [exportCsvLoading, setExportCsvLoading] = useState(false);
  const [exportExcelLoading, setExportExcelLoading] = useState(false);

  useEffect(() => {
    if (!allCustomers?.length) {
      dispatch(fetchAllCustomers());
    }
  }, [dispatch, allCustomers?.length]);

  const fetchData = useCallback(
    async (
      filters,
      page = DEFAULT_PAGINATION_STATE.page,
      limit = DEFAULT_PAGINATION_STATE.limit
    ) => {
      setIsLoadingData(true);
      setFetchError('');

      try {
        const response = await getReceivablesOverdueReport(
          buildReceivablesQueryParams(filters, page, limit)
        );
        const payload = resolveOverdueInvoiceRows(response);
        setData(payload);

        setPagination((current) => {
          const meta = response?.pagination || {};
          const nextPage = parsePositiveNumber(meta.page) ?? page;
          const nextLimit = parsePositiveNumber(meta.limit) ?? limit;
          const normalizedTotal = Number(
            meta.total ?? meta.total_records ?? meta.count ?? current.total ?? payload.length
          );
          const totalFromMeta =
            Number.isFinite(normalizedTotal) && normalizedTotal >= 0
              ? normalizedTotal
              : current.total;
          const resolvedLimit = nextLimit || DEFAULT_PAGE_SIZE;
          const totalPagesFromMeta =
            parsePositiveNumber(meta.totalPages ?? meta.total_pages) ??
            (resolvedLimit ? Math.ceil(totalFromMeta / resolvedLimit) : current.totalPages || 1);

          const nextState = {
            page: nextPage || DEFAULT_PAGINATION_STATE.page,
            limit: resolvedLimit,
            total: totalFromMeta,
            totalPages: Math.max(totalPagesFromMeta || 1, 1),
          };

          if (nextState.total > 0 && nextState.page > nextState.totalPages) {
            nextState.page = nextState.totalPages;
          }

          if (
            current.page === nextState.page &&
            current.limit === nextState.limit &&
            current.total === nextState.total &&
            current.totalPages === nextState.totalPages
          ) {
            return current;
          }

          return nextState;
        });
      } catch (error) {
        setData([]);
        setFetchError(error?.response?.data?.message || t('common.errorLoadingData'));
        setPagination((current) => ({ ...current, total: 0, totalPages: 1 }));
      } finally {
        setIsLoadingData(false);
      }
    },
    [t]
  );

  useEffect(() => {
    fetchData(appliedFilters, pagination.page, pagination.limit);
  }, [appliedFilters, pagination.page, pagination.limit, fetchData]);

  const handleApplyFilter = () => {
    setAppliedFilters(draftFilters);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleClearFilter = () => {
    const nextFilters = createInitialFilters();
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleExportCsv = useCallback(async () => {
    setExportCsvLoading(true);
    try {
      const exportResponse = await getReceivablesOverdueReport(
        buildReceivablesQueryParams(appliedFilters)
      );
      const exportRows = resolveOverdueInvoiceRows(exportResponse);

      if (!exportRows.length) {
        toast.info('No receivables found for export with the current filters.');
        return;
      }

      const csv = generateCsv(csvData(exportRows));
      downloadCsv(csv, 'receivables.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export receivables report'));
    } finally {
      setExportCsvLoading(false);
    }
  }, [appliedFilters]);

  const handleExportExcel = useCallback(async () => {
    setExportExcelLoading(true);
    try {
      const exportResponse = await getReceivablesOverdueReport(
        buildReceivablesQueryParams(appliedFilters)
      );
      const exportRows = Array.isArray(exportResponse?.data?.overdue_invoices)
        ? exportResponse.data.overdue_invoices
        : Array.isArray(exportResponse?.data)
          ? exportResponse.data
          : [];

      if (!exportRows.length) {
        toast.info('No receivables found for export with the current filters.');
        return;
      }

      await downloadExcel(csvData(exportRows), 'receivables.xlsx');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export receivables report'));
    } finally {
      setExportExcelLoading(false);
    }
  }, [appliedFilters]);

  const customerOptions = useMemo(
    () =>
      allCustomers.map((customer) => ({
        value: customer.id,
        label: customer.name,
        billingBook: resolveCustomerBillingBook(customer),
      })),
    [allCustomers]
  );
  const filteredCustomerOptions = useMemo(() => {
    if (draftFilters.billingBooks.length === 0) {
      return customerOptions;
    }

    const allowedBillingBooks = new Set(draftFilters.billingBooks);
    return customerOptions.filter((customer) => allowedBillingBooks.has(customer.billingBook));
  }, [customerOptions, draftFilters.billingBooks]);
  const billingBookOptions = useMemo(() => {
    const customerBillingBooks = allCustomers
      .map((customer) => resolveCustomerBillingBook(customer))
      .filter(Boolean);
    const uniqueBillingBooks = Array.from(
      new Set([...BILLING_BOOK_OPTIONS.map((option) => option.value), ...customerBillingBooks])
    );

    return uniqueBillingBooks.map((billingBook) => ({
      value: billingBook,
      label: billingBook,
    }));
  }, [allCustomers]);
  const selectedOverdueBucketLabel = useMemo(() => {
    const selectedOption = OVERDUE_BUCKET_OPTIONS.find(
      (option) => option.value === draftFilters.overdueBucket
    );
    return selectedOption ? t(selectedOption.labelKey) : undefined;
  }, [draftFilters.overdueBucket, t]);
  const overdueRows = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const totalRevenue = useMemo(
    () => overdueRows.reduce((sum, row) => sum + Number(row.amount ?? row.total_amount ?? 0), 0),
    [overdueRows]
  );
  const totalOutstanding = useMemo(
    () =>
      overdueRows.reduce(
        (sum, row) => sum + Number(row.outstanding ?? row.outstanding_amount ?? 0),
        0
      ),
    [overdueRows]
  );
  const totalInvoices = pagination.total || overdueRows.length;
  const isSingleCustomerSelected = appliedFilters.customerIds.length === 1;
  const displayCurrency = overdueRows[0]?.currency || 'USD';
  const totalCustomers = useMemo(
    () =>
      new Set(
        overdueRows
          .map((row) => row.customer ?? row.customer_name ?? row.customerName)
          .filter(Boolean)
      ).size,
    [overdueRows]
  );
  const tableColumns = useMemo(
    () => createReceivablesOverdueColumns({ navigate, user }),
    [navigate, user]
  );
  const tablePageIndex = Math.max(pagination.page - 1, 0);
  const tablePageSize = pagination.limit || DEFAULT_PAGE_SIZE;
  const table = useReactTable({
    data: overdueRows,
    columns: tableColumns,
    rowCount: pagination.total,
    state: {
      pagination: {
        pageIndex: tablePageIndex,
        pageSize: tablePageSize,
      },
    },
    pageCount: Math.max(pagination.totalPages || 1, 1),
    manualPagination: true,
    getCoreRowModel: getCoreRowModel(),
    onPaginationChange: (updater) => {
      const nextPagination =
        typeof updater === 'function'
          ? updater({ pageIndex: tablePageIndex, pageSize: tablePageSize })
          : updater;

      setPagination((current) => {
        const nextState = {
          ...current,
          page: nextPagination.pageIndex + 1,
          limit: nextPagination.pageSize,
        };

        if (current.page === nextState.page && current.limit === nextState.limit) {
          return current;
        }

        return nextState;
      });
    },
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('receivables.title')}
        description={t('receivables.description')}
        backHref="/invoice-reports"
        backLabel="Back to Reports"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleExportCsv} disabled={exportCsvLoading}>
              {exportCsvLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Preparing CSV
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Export CSV
                </>
              )}
            </Button>
            <Button variant="outline" onClick={handleExportExcel} disabled={exportExcelLoading}>
              {exportExcelLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Preparing Excel
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Export Excel
                </>
              )}
            </Button>
          </div>
        }
      />

      {/* Filter */}
      <div className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <MultiSelectFilter
            label={t('receivables.billingBook')}
            placeholder={t('receivables.allBillingBooks')}
            options={billingBookOptions}
            selectedValues={draftFilters.billingBooks}
            searchPlaceholder={t('receivables.searchBillingBooks')}
            onChange={(billingBooks) =>
              setDraftFilters((current) =>
                applyBillingBookFilter(current, billingBooks, customerOptions)
              )
            }
          />

          <MultiSelectFilter
            label={t('receivables.customer')}
            placeholder={t('receivables.allCustomers')}
            options={filteredCustomerOptions}
            selectedValues={draftFilters.customerIds}
            searchPlaceholder={t('receivables.searchCustomers')}
            onChange={(customerIds) => setDraftFilters((current) => ({ ...current, customerIds }))}
            emptyText={t('receivables.noCustomersFound')}
          />
          <div className="space-y-2">
            <label className="text-sm font-medium">{t('receivables.overdueBucket')}</label>
            <Select
              value={draftFilters.overdueBucket}
              onValueChange={(overdueBucket) =>
                setDraftFilters((current) => ({ ...current, overdueBucket }))
              }
            >
              <SelectTrigger aria-label={t('receivables.overdueBucket')}>
                <SelectValue placeholder={t('receivables.allOverdueBuckets')}>
                  {selectedOverdueBucketLabel}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {OVERDUE_BUCKET_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {t(option.labelKey)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={handleApplyFilter}>{t('common.applyFilter')}</Button>
          <Button variant="outline" onClick={handleClearFilter}>
            {t('common.clear')}
          </Button>
        </div>
      </div>

      {/* Summary Cards - Show only when single customer is selected */}
      {isSingleCustomerSelected && overdueRows.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
          <div className="rounded-lg border bg-card p-5 xl:col-span-2">
            <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
              {t('receivables.totalRevenue', { currency: displayCurrency })}
            </p>
            <div className="mt-2 text-3xl font-bold sm:text-4xl">
              <CurrencyDisplay amount={totalRevenue} currency={displayCurrency} />
            </div>
          </div>

          <div className="rounded-lg border bg-card p-5 xl:col-span-2">
            <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
              {t('receivables.totalOutstanding', { currency: displayCurrency })}
            </p>
            <div className="mt-2 text-3xl font-bold sm:text-4xl">
              <CurrencyDisplay amount={totalOutstanding} currency={displayCurrency} />
            </div>
          </div>

          <div className="rounded-lg border bg-card p-5 xl:col-span-1">
            <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
              {t('receivables.totalCustomers')}
            </p>
            <p className="mt-2 text-3xl font-bold sm:text-4xl">{totalCustomers}</p>
          </div>

          <div className="rounded-lg border bg-card p-5 xl:col-span-1">
            <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
              {t('receivables.totalInvoices')}
            </p>
            <p className="mt-2 text-3xl font-bold sm:text-4xl">{totalInvoices}</p>
          </div>
        </div>
      )}
      {isLoadingData ? (
        <p className="text-sm text-muted-foreground">Loading overdue receivables...</p>
      ) : null}
      {fetchError ? <p className="text-sm text-destructive">{fetchError}</p> : null}

      {overdueRows.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>{t('receivables.emptyTitle')}</EmptyTitle>
            <EmptyDescription>
              {appliedFilters.customerIds.length > 0
                ? t('receivables.emptyDescriptionFiltered')
                : t('receivables.emptyDescription')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="space-y-4">
          <div className="rounded-md border">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <TableHead
                          key={header.id}
                          className={header.column.columnDef.meta?.headerClassName}
                        >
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
                        <TableCell
                          key={cell.id}
                          className={cell.column.columnDef.meta?.cellClassName}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <DataTablePagination table={table} />
        </div>
      )}
    </section>
  );
}
