import { useState, useEffect, useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Plus,
  Edit,
  ChevronsUpDown,
  Search,
  Download,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import {
  fetchCustomers,
  fetchAllCustomers,
  createCustomer,
  updateCustomer,
  setPagination,
} from '@/redux/slices/customerSlice';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
import { DataTablePagination } from '@/components/ui/pagination';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { useAuthUser, isFinanceUser } from '@/hooks/use-auth';
import { BILLING_BOOK_OPTIONS, INVOICE_CURRENCY_OPTIONS, TEAM_CATEGORY_OPTIONS } from '@/constants';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { useCrudDialogState } from '@/hooks/useCrudDialogState';
import { toTrimmedString, toIsoDateStart, toInputDate } from './shared/formValueTransforms';
import * as invoiceApi from '@/services/invoiceApiService';
import { generateCsv, downloadCsv, downloadExcel } from '@/utils/csvHelper';

const columnHelper = createColumnHelper();
const CUSTOMER_CURRENCY_OPTIONS = INVOICE_CURRENCY_OPTIONS.map((currency) => ({
  value: currency.value,
  label: currency.shortLabel,
}));
const CUSTOMER_DEFAULT_DIVISION = 'Aziro India';
const CUSTOMER_DEFAULT_BILLING_BOOK =
  BILLING_BOOK_OPTIONS.find((option) => option.value === CUSTOMER_DEFAULT_DIVISION)?.value ||
  BILLING_BOOK_OPTIONS[0].value;
const CUSTOMER_SKELETON_KEYS = Array.from(
  { length: 5 },
  (_, index) => `customer-skeleton-${index}`
);

const CUSTOMER_DEFAULT_VALUES = {
  name: '',
  billing_book: CUSTOMER_DEFAULT_BILLING_BOOK,
  currencies: [],
  team_category: 'Digital',
  status: 'active',
  msa_start_date: '',
  msa_end_date: '',
  primary_contact_name: '',
  primary_contact_email: '',
  primary_contact_phone: '',
  email: '',
  country: '',
  address: '',
  city: '',
  state: '',
  postal_code: '',
  website: '',
  notes: '',
};

const normalizeCurrencyValues = (value) => {
  if (Array.isArray(value)) {
    return value.map((entry) => toTrimmedString(entry)).filter(Boolean);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];

    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((entry) => toTrimmedString(entry))
        .filter(Boolean);
    }

    return [trimmed];
  }

  return [];
};

const sanitizeCurrencies = (value) => {
  const allowedCurrencyCodes = new Set(CUSTOMER_CURRENCY_OPTIONS.map((currency) => currency.value));
  const normalized = normalizeCurrencyValues(value).filter((currencyCode) =>
    allowedCurrencyCodes.has(currencyCode)
  );

  return Array.from(new Set(normalized));
};

const getCustomerCurrencies = (customer) =>
  sanitizeCurrencies(
    customer?.supported_currencies ?? customer?.currencies ?? customer?.currency ?? ''
  );

const addOptionalDateField = (payload, field, value) => {
  const normalizedValue = toIsoDateStart(value);
  if (normalizedValue) {
    payload[field] = normalizedValue;
  }
};

const addOptionalStringFields = (payload, formData, fields) => {
  fields.forEach((field) => {
    const value = toTrimmedString(formData[field]);
    if (value) {
      payload[field] = value;
    }
  });
};

const buildCustomerPayload = (formData, { division } = {}) => {
  const payload = {
    name: toTrimmedString(formData.name),
    billing_book: formData.billing_book,
    division: toTrimmedString(division) || CUSTOMER_DEFAULT_DIVISION,
    team_category: formData.team_category,
    status: formData.status || 'active',
  };

  const selectedCurrencies = sanitizeCurrencies(formData.currencies);
  payload.supported_currencies = selectedCurrencies;

  addOptionalDateField(payload, 'msa_start_date', formData.msa_start_date);
  addOptionalDateField(payload, 'msa_end_date', formData.msa_end_date);
  addOptionalStringFields(payload, formData, [
    'primary_contact_name',
    'primary_contact_email',
    'primary_contact_phone',
    'email',
    'country',
    'city',
    'state',
    'postal_code',
    'website',
    'notes',
  ]);

  // 'address' in the form maps to 'billing_address' in the API
  const addressValue = toTrimmedString(formData.address);
  if (addressValue) {
    payload.billing_address = addressValue;
  }

  return payload;
};

const getExportCustomers = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};

const getFilteredCustomerSource = ({ allCustomers, customers, hasCustomerSearch }) => {
  if (!hasCustomerSearch) return customers || [];
  if (allCustomers.length > 0) return allCustomers;
  return customers || [];
};

const renderCustomerNameCell = (info) => {
  const customerId = info.row.original.id;
  const customerName = info.getValue();

  if (!customerId) {
    return <span className="font-medium">{customerName}</span>;
  }

  return (
    <Link
      to={`/invoice-customers/${encodeURIComponent(String(customerId))}`}
      className="font-medium text-primary hover:underline"
    >
      {customerName}
    </Link>
  );
};

const renderMutedDashCell = (info) => (
  <span className="text-muted-foreground">{info.getValue() || '-'}</span>
);

const renderCustomerCurrenciesCell = (info) => {
  const currencies = getCustomerCurrencies(info.row.original);
  return (
    <span className="text-muted-foreground">
      {currencies.length > 0 ? currencies.join(', ') : '-'}
    </span>
  );
};

const getCustomerStatusClassName = (status) =>
  status === 'active' ? 'bg-green-500 text-white' : 'bg-gray-500 text-white';

const renderCustomerStatusCell = (info) => {
  const status = info.getValue();
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getCustomerStatusClassName(status)}`}
    >
      {status === 'active' ? 'Active' : 'Inactive'}
    </span>
  );
};

const renderCustomerActionsCell = (props, onEdit) => (
  <div className="flex gap-2">
    <Button variant="ghost" size="sm" onClick={() => onEdit(props.row.original)}>
      <Edit className="h-4 w-4" />
    </Button>
  </div>
);

const createCustomerColumns = ({ onEdit, userCanManageCustomers }) => {
  const columns = [
    columnHelper.accessor('name', {
      header: 'Name',
      cell: renderCustomerNameCell,
    }),
    columnHelper.accessor('billing_book', {
      header: 'Billing Book',
      cell: renderMutedDashCell,
    }),
    columnHelper.accessor('division', {
      header: 'Division',
      cell: renderMutedDashCell,
    }),
    columnHelper.accessor('team_category', {
      header: 'Team Category',
      cell: renderMutedDashCell,
    }),
    columnHelper.accessor('supported_currencies', {
      header: 'Currencies',
      cell: renderCustomerCurrenciesCell,
    }),
    columnHelper.accessor('primary_contact_email', {
      header: 'Email',
      cell: renderMutedDashCell,
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      cell: renderCustomerStatusCell,
    }),
  ];

  if (userCanManageCustomers) {
    columns.push(
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: (props) => renderCustomerActionsCell(props, onEdit),
      })
    );
  }

  return columns;
};

const renderCustomersTable = (table) => (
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
    <DataTablePagination table={table} />
  </div>
);

const renderEmptyCustomerAction = ({
  handleCreate,
  hasCustomerSearch,
  setCustomerSearch,
  t,
  userCanManageCustomers,
}) => {
  if (hasCustomerSearch) {
    return (
      <Button variant="outline" onClick={() => setCustomerSearch('')}>
        {t('customers.clearSearch')}
      </Button>
    );
  }

  if (!userCanManageCustomers) return null;

  return (
    <Button data-testid="customer-add-button" onClick={handleCreate}>
      {t('customers.addButton')}
    </Button>
  );
};

const renderCustomersBody = ({
  handleCreate,
  hasCustomerSearch,
  isLoading,
  setCustomerSearch,
  t,
  table,
  tableData,
  userCanManageCustomers,
}) => {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {CUSTOMER_SKELETON_KEYS.map((key) => (
          <Skeleton key={key} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (tableData.length === 0) {
    return (
      <Empty className="border border-dashed border-border/70 bg-card/50">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Plus className="h-10 w-10 text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle>{t('customers.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {hasCustomerSearch
              ? t('customers.empty.descriptionWithSearch')
              : t('customers.empty.description')}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {renderEmptyCustomerAction({
            handleCreate,
            hasCustomerSearch,
            setCustomerSearch,
            t,
            userCanManageCustomers,
          })}
        </EmptyContent>
      </Empty>
    );
  }

  return renderCustomersTable(table);
};

export default function Customers() {
  const { t } = useTranslation(['invoice-customers', 'invoice-common']);
  const dispatch = useDispatch();
  const authUser = useAuthUser();
  const userCanManageCustomers = isFinanceUser(authUser);
  const {
    customers,
    allCustomers,
    allCustomersLoading,
    allCustomersError,
    loading,
    error,
    pagination,
  } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [currencyPopoverOpen, setCurrencyPopoverOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('');
  const [localPagination, setLocalPagination] = useState({
    pageIndex: 0,
    pageSize: pagination.limit,
  });
  const [exportCsvLoading, setExportCsvLoading] = useState(false);
  const [exportExcelLoading, setExportExcelLoading] = useState(false);
  const {
    isDialogOpen,
    isEditMode,
    selectedItem: selectedCustomer,
    openCreate,
    openEdit,
    closeDialog,
    setIsDialogOpen,
  } = useCrudDialogState();

  const form = useForm({
    defaultValues: CUSTOMER_DEFAULT_VALUES,
  });

  useEffect(() => {
    dispatch(fetchAllCustomers());
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchCustomers({
        page: pagination.page,
        limit: pagination.limit,
      })
    );
  }, [dispatch, pagination.page, pagination.limit]);

  useEffect(() => {
    setLocalPagination({
      pageIndex: 0,
      pageSize: pagination.limit,
    });
  }, [pagination.limit]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedCustomerSearch(customerSearch.trim());
    }, 300);

    return () => clearTimeout(handler);
  }, [customerSearch]);

  const buildCustomerCsvRow = (customer) => {
    const currencies = getCustomerCurrencies(customer);

    return {
      Name: customer.name || '',
      BillingBook: customer.billing_book || '',
      Division: customer.division || '',
      TeamCategory: customer.team_category || '',
      Currencies: currencies.length ? currencies.join(', ') : '',
      Email: customer.primary_contact_email || customer.email || '',
      Status: customer.status === 'active' ? 'Active' : 'Inactive',
    };
  };

  const handleExportCustomersCsv = async () => {
    setExportCsvLoading(true);

    try {
      const response = await invoiceApi.getCustomers();
      const exportCustomers = getExportCustomers(response);

      if (exportCustomers.length === 0) {
        toast.info('No customers found for export.');
        return;
      }

      const rows = exportCustomers.map(buildCustomerCsvRow);
      const csv = generateCsv(rows);
      downloadCsv(csv, 'customers.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export customers'));
    } finally {
      setExportCsvLoading(false);
    }
  };

  const handleExportCustomersExcel = async () => {
    setExportExcelLoading(true);

    try {
      const response = await invoiceApi.getCustomers();
      const exportCustomers = Array.isArray(response)
        ? response
        : Array.isArray(response?.data)
          ? response.data
          : [];

      if (exportCustomers.length === 0) {
        toast.info('No customers found for export.');
        return;
      }

      const rows = exportCustomers.map(buildCustomerCsvRow);
      await downloadExcel(rows, 'customers.xlsx');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export customers'));
    } finally {
      setExportExcelLoading(false);
    }
  };

  const hasCustomerSearch = Boolean(debouncedCustomerSearch);

  const filteredCustomers = useMemo(() => {
    const source = getFilteredCustomerSource({ allCustomers, customers, hasCustomerSearch });

    if (!hasCustomerSearch) {
      return source;
    }

    const query = debouncedCustomerSearch.toLowerCase();
    const startsWithMatches = [];
    const containsMatches = [];

    source.forEach((customer) => {
      const name = customer?.name?.toLowerCase();
      if (!name) return;

      if (name.startsWith(query)) {
        startsWithMatches.push(customer);
      } else if (name.includes(query)) {
        containsMatches.push(customer);
      }
    });

    return startsWithMatches.concat(containsMatches);
  }, [allCustomers, customers, debouncedCustomerSearch, hasCustomerSearch]);

  useEffect(() => {
    if (hasCustomerSearch) {
      setLocalPagination((prev) => ({
        ...prev,
        pageIndex: 0,
      }));
    }
  }, [hasCustomerSearch, debouncedCustomerSearch]);

  const handleCreate = () => {
    if (!userCanManageCustomers) {
      toast.error(t('messages.unauthorized'));
      return;
    }

    openCreate();
    form.reset(CUSTOMER_DEFAULT_VALUES);
    setCurrencyPopoverOpen(false);
  };

  const handleEdit = useCallback(
    (customer) => {
      if (!userCanManageCustomers) {
        toast.error(t('messages.unauthorized'));
        return;
      }

      openEdit(customer);
      form.reset({
        name: customer.name || '',
        billing_book: customer.billing_book || CUSTOMER_DEFAULT_BILLING_BOOK,
        currencies: getCustomerCurrencies(customer),
        team_category: customer.team_category || 'Digital',
        status: customer.status || 'active',
        msa_start_date: toInputDate(customer.msa_start_date),
        msa_end_date: toInputDate(customer.msa_end_date),
        primary_contact_name: customer.primary_contact_name || '',
        primary_contact_email: customer.primary_contact_email || '',
        primary_contact_phone: customer.primary_contact_phone || '',
        email: customer.email || '',
        country: customer.country || '',
        address: customer.address || customer.billing_address || '',
        city: customer.city || '',
        state: customer.state || '',
        postal_code: customer.postal_code || '',
        website: customer.website || '',
        notes: customer.notes || '',
      });
      setCurrencyPopoverOpen(false);
    },
    [form, openEdit, t, userCanManageCustomers]
  );

  const onSubmit = async (data) => {
    if (!userCanManageCustomers) {
      toast.error(t('messages.unauthorized'));
      return;
    }

    try {
      const payload = buildCustomerPayload(data, {
        division: isEditMode ? selectedCustomer?.division : CUSTOMER_DEFAULT_DIVISION,
      });

      if (isEditMode) {
        await dispatch(updateCustomer({ id: selectedCustomer.id, data: payload })).unwrap();
        toast.success('Customer updated successfully');
      } else {
        await dispatch(createCustomer(payload)).unwrap();
        toast.success('Customer created successfully');
      }
      closeDialog();
      form.reset(CUSTOMER_DEFAULT_VALUES);
      setCurrencyPopoverOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to save customer');
    }
  };

  const columns = createCustomerColumns({ onEdit: handleEdit, userCanManageCustomers });

  const tableData = filteredCustomers;
  const isClientPagination = hasCustomerSearch;
  const tablePaginationState = isClientPagination
    ? localPagination
    : {
        pageIndex: pagination.page - 1,
        pageSize: pagination.limit,
      };
  const resolvedPageCount = isClientPagination
    ? Math.max(Math.ceil(tableData.length / Math.max(tablePaginationState.pageSize, 1)), 1)
    : pagination.totalPages;

  const table = useReactTable({
    data: tableData,
    columns,
    rowCount: isClientPagination ? tableData.length : pagination.total,
    state: {
      sorting,
      pagination: tablePaginationState,
    },
    pageCount: resolvedPageCount,
    manualPagination: !isClientPagination,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      if (isClientPagination) {
        setLocalPagination((prev) => (typeof updater === 'function' ? updater(prev) : updater));
        return;
      }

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
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const isTableLoading = loading || (hasCustomerSearch && allCustomersLoading);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('customers.title')}
        description={t('customers.subtitle')}
        actions={
          <>
            {userCanManageCustomers && (
              <Button data-testid="customer-add-button" variant="outline" onClick={handleCreate}>
                <Plus className="mr-2 h-4 w-4" />
                {t('customers.addButton')}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={handleExportCustomersCsv}
              disabled={exportCsvLoading}
            >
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
              onClick={handleExportCustomersExcel}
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
      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="customer-search"
          placeholder={t('customers.searchPlaceholder')}
          aria-label={t('customers.searchLabel')}
          value={customerSearch}
          onChange={(event) => setCustomerSearch(event.target.value)}
          className="pl-9"
        />
      </div>

      {allCustomersError && hasCustomerSearch && (
        <p className="text-sm text-destructive">{t('customers.errors.searchLoadFailed')}</p>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          <p className="font-medium">{t('customers.errors.loadingTitle')}</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, t('customers.errors.loadingDescription'))}
          </p>
        </div>
      )}

      {renderCustomersBody({
        handleCreate,
        hasCustomerSearch,
        isLoading: isTableLoading,
        setCustomerSearch,
        t,
        table,
        tableData,
        userCanManageCustomers,
      })}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen && !userCanManageCustomers) {
            toast.error(t('messages.unauthorized'));
            return;
          }
          setIsDialogOpen(nextOpen);
        }}
      >
        <DialogContent
          className="max-h-[90vh] max-w-3xl overflow-y-auto"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Customer' : 'Create Customer'}</DialogTitle>
            <DialogDescription>
              Add or update customer details used for invoicing and billing.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="name"
                  rules={{
                    required: 'Name is required',
                    minLength: { value: 2, message: 'Name must be at least 2 characters' },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name *</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Customer name"
                          data-testid="customer-form-name"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="billing_book"
                  rules={{ required: 'Billing book is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Billing Book *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select billing book" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {BILLING_BOOK_OPTIONS.map((billingBook) => (
                            <SelectItem key={billingBook.value} value={billingBook.value}>
                              {billingBook.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="currencies"
                  render={({ field }) => {
                    const selectedCurrencies = sanitizeCurrencies(field.value);
                    const selectedLabel =
                      selectedCurrencies.length > 0
                        ? selectedCurrencies.join(', ')
                        : 'Select currencies';

                    const toggleCurrency = (currencyCode) => {
                      const nextValues = selectedCurrencies.includes(currencyCode)
                        ? selectedCurrencies.filter((code) => code !== currencyCode)
                        : [...selectedCurrencies, currencyCode];
                      field.onChange(nextValues);
                    };

                    return (
                      <FormItem>
                        <FormLabel>Currencies</FormLabel>
                        <Popover open={currencyPopoverOpen} onOpenChange={setCurrencyPopoverOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <button
                                type="button"
                                aria-expanded={currencyPopoverOpen}
                                data-testid="customer-currencies-trigger"
                                className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              >
                                <span className="truncate text-left text-muted-foreground">
                                  {selectedLabel}
                                </span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent
                            align="start"
                            data-testid="customer-currencies-popover"
                            className="w-[var(--radix-popover-trigger-width)] p-2"
                          >
                            <div className="space-y-2">
                              {CUSTOMER_CURRENCY_OPTIONS.map((currency) => (
                                <label
                                  key={currency.value}
                                  data-testid={`customer-currency-option-${currency.value}`}
                                  className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted"
                                >
                                  <Checkbox
                                    checked={selectedCurrencies.includes(currency.value)}
                                    onCheckedChange={() => toggleCurrency(currency.value)}
                                  />
                                  <span className="text-sm">{currency.label}</span>
                                </label>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />

                <FormField
                  control={form.control}
                  name="team_category"
                  rules={{ required: 'Team category is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Team Category *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select team category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {TEAM_CATEGORY_OPTIONS.map((teamCategory) => (
                            <SelectItem key={teamCategory.value} value={teamCategory.value}>
                              {teamCategory.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  rules={{ required: 'Status is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="capitalize">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="msa_start_date"
                  rules={{ required: 'MSA start date is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>MSA Start Date *</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" data-testid="customer-form-msa-start" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="msa_end_date"
                  rules={{ required: 'MSA end date is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>MSA End Date *</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" data-testid="customer-form-msa-end" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="primary_contact_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Primary Contact Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Primary contact person" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="primary_contact_email"
                  rules={{ pattern: { value: /^\S+@\S+$/i, message: 'Invalid email' } }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Primary Contact Email</FormLabel>
                      <FormControl>
                        <Input {...field} type="email" placeholder="contact@company.com" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="primary_contact_phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Primary Contact Phone</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="+1-555-0123" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  rules={{ pattern: { value: /^\S+@\S+$/i, message: 'Invalid email' } }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company Email</FormLabel>
                      <FormControl>
                        <Input {...field} type="email" placeholder="info@company.com" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="country"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Country</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Country" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="website"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Website</FormLabel>
                      <FormControl>
                        <Input {...field} type="url" placeholder="https://example.com" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Address</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Street address" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="city"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>City</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="City" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>State</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="State" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="postal_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Postal Code</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Postal code" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea {...field} rows={3} placeholder="Additional customer notes" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsDialogOpen(false)}
                  data-testid="customer-form-cancel"
                >
                  Cancel
                </Button>
                <Button type="submit" data-testid="customer-form-submit">
                  {isEditMode ? 'Update' : 'Create'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
