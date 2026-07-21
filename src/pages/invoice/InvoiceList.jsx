import { useState, useEffect, useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Filter, X, Upload, Loader2, Download, Search, FileSpreadsheet } from 'lucide-react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import { fetchInvoices, setFilters, setPagination } from '@/redux/slices/invoiceSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchAllProjects } from '@/redux/slices/projectSlice';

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
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
} from '@/components/ui/empty';
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { InvoiceTableActions } from '@/components/invoice/InvoiceTableActions';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { DataTablePagination } from '@/components/ui/pagination';
import { useFilterState } from '@/hooks/useFilterState';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { parseDecimalInputOrZero } from '@/lib/decimalInput';
import { resolveInvoiceId } from './shared/invoiceIdentity';
import {
  getInvoiceCustomerName,
  getInvoiceOutstandingAmount,
  getInvoiceProjectName,
  getInvoiceTotalAmount,
} from './shared/invoicePresentation';
import { BulkInvoiceUploadDialog } from '@/components/invoice/BulkInvoiceUploadDialog';
import * as invoiceApi from '@/services/invoiceApiService';
import { generateCsv, downloadCsv, downloadExcel } from '@/utils/csvHelper';
import { isArAdmin } from '@/hooks/use-auth';

const columnHelper = createColumnHelper();
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };
const DEFAULT_INVOICE_LIST_SORT = '-created_at';
const INVOICE_LIST_SKELETON_KEYS = Array.from(
  { length: 5 },
  (_, index) => `invoice-list-skeleton-${index}`
);

const STATUS_FILTER_OPTIONS_KEYS = [
  { value: '', labelKey: 'list.filters.allStatuses' },
  { value: 'open', labelKey: 'list.filters.open' },
  { value: 'paid', labelKey: 'list.filters.paid' },
];

const ALLOWED_STATUS_FILTER_VALUES = new Set(
  STATUS_FILTER_OPTIONS_KEYS.map((option) => option.value).filter(Boolean)
);
const INITIAL_INVOICE_FILTERS = {
  status: '',
  customer_id: '',
  project_id: '',
  division: '',
  date_from: '',
  date_to: '',
};

const normalizeInvoiceListSort = (sort) => {
  if (!sort) return DEFAULT_INVOICE_LIST_SORT;

  const normalizedSort = String(sort).trim().toLowerCase();
  if (normalizedSort === 'aging' || normalizedSort === '-aging') {
    return DEFAULT_INVOICE_LIST_SORT;
  }

  return sort;
};

const withInvoiceListSort = (params = {}) => ({
  ...params,
  sort: normalizeInvoiceListSort(params.sort),
});

const sanitizeInvoiceFilters = (params = {}) => {
  const sanitized = { ...params };

  if ('division' in sanitized) {
    sanitized.division = '';
  }

  // normalize team to empty string so reducer merge clears previous value
  if ('team' in sanitized) {
    sanitized.team = '';
  }

  const normalizedStatus = typeof sanitized.status === 'string' ? sanitized.status : '';
  sanitized.status =
    normalizedStatus && !ALLOWED_STATUS_FILTER_VALUES.has(normalizedStatus) ? '' : normalizedStatus;
  return sanitized;
};

const parseInvoiceDate = (value) => {
  if (!value) return null;

  const parsed =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00`)
      : new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getInvoiceAgeDays = (invoice) => {
  const invoiceDate = parseInvoiceDate(invoice?.invoice_date);
  if (!invoiceDate) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  invoiceDate.setHours(0, 0, 0, 0);

  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.floor((today - invoiceDate) / msPerDay));
};

const renderAgingValue = (ageDays) => {
  if (ageDays == null) {
    return <span className="text-muted-foreground">-</span>;
  }

  if (ageDays <= 9) {
    return <span className="text-emerald-700 font-medium">{ageDays}d </span>;
  }

  if (ageDays > 30) {
    return <span className="text-red-600 font-semibold">{ageDays}d </span>;
  }

  return <span className="text-orange-600 font-medium">{ageDays}d </span>;
};

const buildInvoiceCsvRow = (invoice, customers, projects) => {
  const normalizedDate = parseInvoiceDate(invoice?.invoice_date);

  return {
    'Invoice #': invoice?.invoice_number || '',
    Date: normalizedDate
      ? normalizedDate.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : '',
    Customer: getInvoiceCustomerName(invoice, customers),
    Project: getInvoiceProjectName(invoice, projects),
    Amount: parseDecimalInputOrZero(invoice?.total_amount ?? 0, MONEY_INPUT_OPTIONS).toFixed(2),
    Outstanding: parseDecimalInputOrZero(
      invoice?.outstanding_amount ?? 0,
      MONEY_INPUT_OPTIONS
    ).toFixed(2),
    Currency: invoice?.currency || '',
    Aging: getInvoiceAgeDays(invoice) || 0,
    Status: invoice?.status || '',
  };
};

const buildProjectFilterOptions = (projects, customerId, allProjectsLabel) => {
  const normalizedCustomerId = customerId ? String(customerId) : '';
  const filteredProjects = normalizedCustomerId
    ? projects.filter((project) => String(project.customer_id) === normalizedCustomerId)
    : projects;

  return [
    { value: '', label: allProjectsLabel },
    ...filteredProjects.map((project) => ({ value: project.id, label: project.name })),
  ];
};

const hasActiveInvoiceFilters = (filters) => Object.values(filters).some(Boolean);

const renderInvoiceNumberCell = (info, onView) => (
  <button
    type="button"
    onClick={() => onView(info.row.original)}
    className="font-medium text-az-primary hover:underline"
  >
    {info.getValue()}
  </button>
);

const renderMutedCell = (info) => <span className="text-muted-foreground">{info.getValue()}</span>;

const renderCurrencyCell = (info) => (
  <CurrencyDisplay amount={info.getValue()} currency={info.row.original.currency} />
);

const renderInvoiceActionsCell = (props, onView, onEdit, userIsArAdmin) => (
  <InvoiceTableActions
    invoice={props.row.original}
    onView={() => onView(props.row.original)}
    onEdit={userIsArAdmin ? () => onEdit(props.row.original) : undefined}
  />
);

const createInvoiceColumns = ({ t, allCustomers, allProjects, onView, onEdit, userIsArAdmin }) => [
  columnHelper.accessor('invoice_number', {
    header: t('list.table.invoiceNumber'),
    cell: (info) => renderInvoiceNumberCell(info, onView),
  }),
  columnHelper.accessor('invoice_date', {
    header: t('list.table.date'),
    cell: (info) => <DateDisplay date={info.getValue()} />,
  }),
  columnHelper.accessor((row) => getInvoiceCustomerName(row, allCustomers), {
    id: 'customer_name',
    header: t('list.table.customer'),
    cell: renderMutedCell,
  }),
  columnHelper.accessor((row) => getInvoiceProjectName(row, allProjects), {
    id: 'project_name',
    header: t('list.table.project'),
    cell: renderMutedCell,
  }),
  columnHelper.accessor((row) => getInvoiceTotalAmount(row), {
    id: 'total_amount',
    header: t('list.table.amount'),
    cell: renderCurrencyCell,
  }),
  columnHelper.accessor((row) => getInvoiceOutstandingAmount(row), {
    id: 'outstanding_amount',
    header: t('list.table.outstanding'),
    cell: renderCurrencyCell,
  }),
  columnHelper.accessor((row) => getInvoiceAgeDays(row), {
    id: 'aging',
    header: t('list.table.aging'),
    cell: (info) => renderAgingValue(info.getValue()),
    enableSorting: false,
  }),
  columnHelper.accessor('status', {
    header: t('list.table.status'),
    cell: (info) => <InvoiceStatusBadge status={info.getValue()} />,
  }),
  columnHelper.display({
    id: 'actions',
    header: t('list.table.actions'),
    cell: (props) => renderInvoiceActionsCell(props, onView, onEdit, userIsArAdmin),
  }),
];

const renderInvoiceTable = (table) => (
  <div className="space-y-4">
    <div className="rounded-md border">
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

    {/* Pagination */}
    <DataTablePagination table={table} />
  </div>
);

const renderEmptyInvoiceAction = ({
  hasActiveFilters,
  handleClearFilters,
  navigate,
  t,
  userIsArAdmin,
}) => {
  if (hasActiveFilters) {
    return <Button onClick={handleClearFilters}>{t('list.actions.clearFilters')}</Button>;
  }

  if (!userIsArAdmin) {
    return null;
  }

  return (
    <Button onClick={() => navigate('/invoices/create')}>{t('list.actions.createInvoice')}</Button>
  );
};

const renderInvoiceListBody = ({
  hasActiveFilters,
  handleClearFilters,
  invoices,
  loading,
  navigate,
  t,
  table,
  userIsArAdmin,
}) => {
  if (loading) {
    return (
      <div className="space-y-3">
        {INVOICE_LIST_SKELETON_KEYS.map((key) => (
          <Skeleton key={key} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <Empty className="border border-dashed border-border/70 bg-card/50">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Plus className="h-10 w-10 text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle>{t('list.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {hasActiveFilters
              ? t('list.empty.descriptionWithFilters')
              : t('list.empty.description')}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {renderEmptyInvoiceAction({
            hasActiveFilters,
            handleClearFilters,
            navigate,
            t,
            userIsArAdmin,
          })}
        </EmptyContent>
      </Empty>
    );
  }

  return renderInvoiceTable(table);
};

export default function InvoiceList() {
  const { t } = useTranslation(['invoice-list', 'invoice-common']);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { invoices, loading, error, pagination, filters } = useSelector((state) => state.invoice);
  const { allCustomers } = useSelector((state) => state.customer);
  const { allProjects } = useSelector((state) => state.project);
  const { user } = useSelector((state) => state.auth);
  const userIsArAdmin = isArAdmin(user);
  const [sorting, setSorting] = useState([]);
  const [showFilters, setShowFilters] = useState(true);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [exportCsvLoading, setExportCsvLoading] = useState(false);
  const [exportExcelLoading, setExportExcelLoading] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [debouncedInvoiceSearch, setDebouncedInvoiceSearch] = useState('');
  const {
    filters: localFilters,
    setFilter,
    replaceFilters,
  } = useFilterState(INITIAL_INVOICE_FILTERS);
  const sanitizedReduxFilters = useMemo(() => sanitizeInvoiceFilters(filters), [filters]);
  const hasActiveFilters = hasActiveInvoiceFilters(localFilters);
  const projectOptions = useMemo(
    () =>
      buildProjectFilterOptions(
        allProjects,
        localFilters.customer_id,
        t('list.filters.allProjects')
      ),
    [localFilters.customer_id, allProjects, t]
  );

  useEffect(() => {
    const needsSanitizing =
      filters.division ||
      filters.team ||
      (filters.status && !ALLOWED_STATUS_FILTER_VALUES.has(filters.status)) ||
      (!filters.customer_id && filters.project_id);

    if (needsSanitizing) {
      dispatch(setFilters(sanitizedReduxFilters));
    }
    dispatch(fetchAllCustomers());
    dispatch(fetchAllProjects());
    // Initial list load intentionally reuses the persisted Redux filters only once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  useEffect(() => {
    const trimmed = invoiceSearch.trim();

    // Allow clearing the search to reset results, but
    // avoid firing invoice_number searches for 1-2 chars.
    const handler = setTimeout(() => {
      if (trimmed.length < 3) {
        setDebouncedInvoiceSearch('');
      } else {
        setDebouncedInvoiceSearch(trimmed);
      }
    }, 300);

    return () => clearTimeout(handler);
  }, [invoiceSearch]);

  useEffect(() => {
    const searchValue = debouncedInvoiceSearch.trim();

    const baseParams = {
      ...sanitizedReduxFilters,
      page: 1,
      limit: pagination.limit,
    };

    if (searchValue) {
      baseParams.invoice_number = searchValue;
    }

    dispatch(fetchInvoices(withInvoiceListSort(baseParams)));
    dispatch(
      setPagination({
        page: 1,
        limit: pagination.limit,
      })
    );
    // We intentionally omit sanitizedReduxFilters and pagination from deps to avoid
    // duplicate fetches when filters or page size change; those flows explicitly
    // call fetchInvoices with the right params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedInvoiceSearch, dispatch]);

  useEffect(() => {
    if (!localFilters.project_id || !localFilters.customer_id) {
      return;
    }

    const normalizedCustomerId = String(localFilters.customer_id);
    const projectMatchesCustomer = allProjects.some(
      (project) =>
        String(project.id) === String(localFilters.project_id) &&
        String(project.customer_id) === normalizedCustomerId
    );

    if (!projectMatchesCustomer) {
      setFilter('project_id', '');
    }
  }, [localFilters.customer_id, localFilters.project_id, allProjects, setFilter]);

  const handleApplyFilters = () => {
    const nextFilters = sanitizeInvoiceFilters(localFilters);
    dispatch(setFilters(nextFilters));
    dispatch(
      fetchInvoices(
        withInvoiceListSort({
          ...nextFilters,
          page: 1,
          limit: pagination.limit,
          invoice_number: hasInvoiceSearch ? debouncedInvoiceSearch : undefined,
        })
      )
    );
  };

  const handleClearFilters = () => {
    const wasSearching = Boolean(debouncedInvoiceSearch);

    const resetFilters = sanitizeInvoiceFilters(INITIAL_INVOICE_FILTERS);
    // Clear any active invoice search
    if (wasSearching) {
      setInvoiceSearch('');
      setDebouncedInvoiceSearch('');
    }

    replaceFilters(resetFilters);
    dispatch(setFilters(resetFilters));

    // Always refetch explicitly using the cleared filters so we don't rely on
    // the search effect (which intentionally omits filter/pagination deps).
    dispatch(
      fetchInvoices(
        withInvoiceListSort({
          ...resetFilters,
          page: 1,
          limit: pagination.limit,
        })
      )
    );
  };

  const handleView = (invoice) => {
    const invoiceId = resolveInvoiceId(invoice);
    if (!invoiceId) {
      toast.error(t('list.errors.missingId'));
      return;
    }
    navigate(`/invoices/${invoiceId}`);
  };

  const handleEdit = (invoice) => {
    const invoiceId = resolveInvoiceId(invoice);
    if (!invoiceId) {
      toast.error(t('list.errors.missingId'));
      return;
    }
    navigate(`/invoices/${invoiceId}/edit`);
  };
  const hasInvoiceSearch = Boolean(debouncedInvoiceSearch);

  const handleExportInvoicesCsv = useCallback(async () => {
    setExportCsvLoading(true);

    try {
      const exportParams = { ...sanitizedReduxFilters };
      delete exportParams.page;
      delete exportParams.limit;

      const response = await invoiceApi.getInvoices(withInvoiceListSort(exportParams));
      const exportInvoices = Array.isArray(response?.data) ? response.data : [];

      if (exportInvoices.length === 0) {
        toast.info('No invoices found for export with the current filters.');
        return;
      }

      const rows = exportInvoices.map((invoice) =>
        buildInvoiceCsvRow(invoice, allCustomers, allProjects)
      );
      const csv = generateCsv(rows);
      downloadCsv(csv, 'invoices.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export invoices'));
    } finally {
      setExportCsvLoading(false);
    }
  }, [sanitizedReduxFilters, allCustomers, allProjects]);

  const handleExportInvoicesExcel = useCallback(async () => {
    setExportExcelLoading(true);

    try {
      const exportParams = { ...sanitizedReduxFilters };
      delete exportParams.page;
      delete exportParams.limit;

      const response = await invoiceApi.getInvoices(withInvoiceListSort(exportParams));
      const exportInvoices = Array.isArray(response?.data) ? response.data : [];

      if (exportInvoices.length === 0) {
        toast.info('No invoices found for export with the current filters.');
        return;
      }

      const rows = exportInvoices.map((invoice) =>
        buildInvoiceCsvRow(invoice, allCustomers, allProjects)
      );
      await downloadExcel(rows, 'invoices.xlsx');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export invoices'));
    } finally {
      setExportExcelLoading(false);
    }
  }, [sanitizedReduxFilters, allCustomers, allProjects]);

  const columns = createInvoiceColumns({
    t,
    allCustomers,
    allProjects,
    onView: handleView,
    onEdit: handleEdit,
    userIsArAdmin,
  });

  const table = useReactTable({
    data: invoices,
    columns,
    rowCount: pagination.total,
    state: {
      sorting,
      pagination: {
        pageIndex: pagination.page - 1,
        pageSize: pagination.limit,
      },
    },
    pageCount: pagination.totalPages,
    manualPagination: true,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      const newPagination =
        typeof updater === 'function'
          ? updater({
              pageIndex: pagination.page - 1,
              pageSize: pagination.limit,
            })
          : updater;

      const newPage = newPagination.pageIndex + 1;
      const newLimit = newPagination.pageSize;

      dispatch(
        setPagination({
          page: newPage,
          limit: newLimit,
        })
      );

      // Fetch invoices with new pagination
      dispatch(
        fetchInvoices(
          withInvoiceListSort({
            ...sanitizedReduxFilters,
            page: newPage,
            limit: newLimit,
            invoice_number: hasInvoiceSearch ? debouncedInvoiceSearch : undefined,
          })
        )
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('list.title')}
        description={t('list.subtitle')}
        actions={
          <>
            <Button
              variant={showFilters ? 'default' : 'outline'}
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="h-4 w-4 mr-2" />
              {showFilters ? t('list.actions.hideFilters') : t('list.actions.showFilters')}
            </Button>
            {userIsArAdmin && (
              <Button variant="outline" onClick={() => setBulkUploadOpen(true)}>
                <Upload className="h-4 w-4 mr-2" />
                {t('list.actions.bulkUpload')}
              </Button>
            )}
            {userIsArAdmin && (
              <Button
                variant="outline"
                onClick={() => navigate('/invoices/create')}
                data-testid="create-invoice-button"
              >
                <Plus className="h-4 w-4 mr-2" />
                {t('list.actions.createInvoice')}
              </Button>
            )}

            <Button variant="outline" onClick={handleExportInvoicesCsv} disabled={exportCsvLoading}>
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
            <Button
              variant="outline"
              onClick={handleExportInvoicesExcel}
              disabled={exportExcelLoading}
            >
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
          </>
        }
      />

      <InvoiceFilterCard
        visible={showFilters}
        actions={
          <>
            <Button onClick={handleApplyFilters}>{t('list.actions.applyFilters')}</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              <X className="h-4 w-4 mr-2" />
              {t('list.actions.clearFilters')}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t('list.filters.status')}</label>
            <Select
              value={localFilters.status}
              onValueChange={(value) => setFilter('status', value)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('list.filters.allStatuses')} />
              </SelectTrigger>
              <SelectContent>
                {STATUS_FILTER_OPTIONS_KEYS.map((option) => (
                  <SelectItem key={option.value || 'all'} value={option.value}>
                    {t(option.labelKey)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('list.filters.customer')}</label>
            <EntitySearchSelect
              value={localFilters.customer_id}
              onValueChange={(value) => setFilter('customer_id', value)}
              placeholder={t('list.filters.allCustomers')}
              searchPlaceholder={t('list.filters.searchCustomer')}
              emptyText={t('list.filters.noCustomers')}
              options={[
                { value: '', label: t('list.filters.allCustomers') },
                ...allCustomers.map((customer) => ({
                  value: customer.id,
                  label: customer.name,
                })),
              ]}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('list.filters.project')}</label>
            <EntitySearchSelect
              value={localFilters.project_id}
              onValueChange={(value) => setFilter('project_id', value)}
              placeholder={t('list.filters.allProjects')}
              searchPlaceholder={t('list.filters.searchProject')}
              emptyText={t('list.filters.noProjects')}
              options={projectOptions}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('list.filters.dateFrom')}</label>
            <Input
              type="date"
              value={localFilters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('list.filters.dateTo')}</label>
            <Input
              type="date"
              value={localFilters.date_to}
              onChange={(e) => setFilter('date_to', e.target.value)}
            />
          </div>
        </div>
      </InvoiceFilterCard>

      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="invoice-search"
          placeholder="Search by invoice #"
          aria-label="Search invoices"
          value={invoiceSearch}
          onChange={(event) => setInvoiceSearch(event.target.value)}
          className="pl-9"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
          <p className="font-medium">{t('list.errors.loadingTitle')}</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, t('list.errors.loadingDescription'))}
          </p>
        </div>
      )}

      {renderInvoiceListBody({
        hasActiveFilters,
        handleClearFilters,
        invoices,
        loading,
        navigate,
        t,
        table,
        userIsArAdmin,
      })}
      <BulkInvoiceUploadDialog
        open={bulkUploadOpen}
        onOpenChange={setBulkUploadOpen}
        onSuccess={() =>
          dispatch(
            fetchInvoices(
              withInvoiceListSort({ ...sanitizedReduxFilters, page: 1, limit: pagination.limit })
            )
          )
        }
      />
    </section>
  );
}
