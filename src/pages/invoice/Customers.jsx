import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Plus, Trash2, Edit, ChevronsUpDown } from 'lucide-react';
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
  createCustomer,
  updateCustomer,
  deleteCustomer,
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
import { Switch } from '@/components/ui/switch';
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
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTablePagination } from '@/components/ui/pagination';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { INVOICE_CURRENCY_OPTIONS } from '@/constants';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';

const columnHelper = createColumnHelper();
const CUSTOMER_CURRENCY_OPTIONS = INVOICE_CURRENCY_OPTIONS.map((currency) => ({
  value: currency.value,
  label: currency.shortLabel,
}));

const CUSTOMER_DEFAULT_VALUES = {
  name: '',
  billing_book: 'India Billing',
  division: 'Aziro India',
  currencies: [],
  is_gst_applicable: false,
  gst_percentage: '18.00',
  credit_period_days: 30,
  team_category: 'Digital',
  status: 'active',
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

const toTrimmedString = (value) => String(value ?? '').trim();

const toOptionalNumber = (value) => {
  if (value === '' || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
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

const buildCustomerPayload = (formData) => {
  const isGstApplicable = Boolean(formData.is_gst_applicable);
  const payload = {
    name: toTrimmedString(formData.name),
    billing_book: formData.billing_book,
    division: formData.division,
    is_gst_applicable: isGstApplicable,
    credit_period_days: toOptionalNumber(formData.credit_period_days) ?? 30,
    team_category: formData.team_category,
    status: formData.status || 'active',
  };

  const selectedCurrencies = sanitizeCurrencies(formData.currencies);
  payload.supported_currencies = selectedCurrencies;

  if (isGstApplicable) {
    const gstPercentage = toOptionalNumber(formData.gst_percentage);
    payload.gst_percentage = gstPercentage !== undefined ? Number(gstPercentage.toFixed(2)) : 0;
  } else {
    payload.gst_percentage = 0;
  }

  [
    'primary_contact_name',
    'primary_contact_email',
    'primary_contact_phone',
    'email',
    'country',
    'address',
    'city',
    'state',
    'postal_code',
    'website',
    'notes',
  ].forEach((field) => {
    const value = toTrimmedString(formData[field]);
    if (value) {
      payload[field] = value;
    }
  });

  return payload;
};

export default function Customers() {
  const dispatch = useDispatch();
  const { customers, loading, error, pagination } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState(null);
  const [currencyPopoverOpen, setCurrencyPopoverOpen] = useState(false);
  const [isGstApplicable, setIsGstApplicable] = useState(CUSTOMER_DEFAULT_VALUES.is_gst_applicable);

  const form = useForm({
    defaultValues: CUSTOMER_DEFAULT_VALUES,
  });

  useEffect(() => {
    dispatch(
      fetchCustomers({
        page: 1,
        limit: 25,
      })
    );
  }, [dispatch]);

  const handleCreate = () => {
    setIsEditMode(false);
    setSelectedCustomer(null);
    form.reset(CUSTOMER_DEFAULT_VALUES);
    setIsGstApplicable(CUSTOMER_DEFAULT_VALUES.is_gst_applicable);
    setCurrencyPopoverOpen(false);
    setIsDialogOpen(true);
  };

  const handleEdit = (customer) => {
    const customerIsGstApplicable = Boolean(customer.is_gst_applicable);
    setIsEditMode(true);
    setSelectedCustomer(customer);
    form.reset({
      name: customer.name || '',
      billing_book: customer.billing_book || 'India Billing',
      division: customer.division || 'Aziro India',
      currencies: getCustomerCurrencies(customer),
      is_gst_applicable: customerIsGstApplicable,
      gst_percentage:
        customer.gst_percentage !== null && customer.gst_percentage !== undefined
          ? String(customer.gst_percentage)
          : '',
      credit_period_days: customer.credit_period_days ?? 30,
      team_category: customer.team_category || 'Digital',
      status: customer.status || 'active',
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
    setIsGstApplicable(customerIsGstApplicable);
    setCurrencyPopoverOpen(false);
    setIsDialogOpen(true);
  };

  const handleDeleteClick = (customer) => {
    setCustomerToDelete(customer);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    try {
      await dispatch(deleteCustomer(customerToDelete.id)).unwrap();
      toast.success('Customer deleted successfully');
      setDeleteDialogOpen(false);
      setCustomerToDelete(null);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete customer');
    }
  };

  const onSubmit = async (data) => {
    try {
      const payload = buildCustomerPayload(data);

      if (isEditMode) {
        await dispatch(updateCustomer({ id: selectedCustomer.id, data: payload })).unwrap();
        toast.success('Customer updated successfully');
      } else {
        await dispatch(createCustomer(payload)).unwrap();
        toast.success('Customer created successfully');
      }
      setIsDialogOpen(false);
      form.reset(CUSTOMER_DEFAULT_VALUES);
      setIsGstApplicable(CUSTOMER_DEFAULT_VALUES.is_gst_applicable);
      setCurrencyPopoverOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Failed to save customer');
    }
  };

  const columns = [
    columnHelper.accessor('name', {
      header: 'Name',
      cell: (info) => <span className="font-medium">{info.getValue()}</span>,
    }),
    columnHelper.accessor('billing_book', {
      header: 'Billing Book',
      cell: (info) => <span className="text-muted-foreground">{info.getValue() || '-'}</span>,
    }),
    columnHelper.accessor('division', {
      header: 'Division',
      cell: (info) => <span className="text-muted-foreground">{info.getValue() || '-'}</span>,
    }),
    columnHelper.accessor('team_category', {
      header: 'Team Category',
      cell: (info) => <span className="text-muted-foreground">{info.getValue() || '-'}</span>,
    }),
    columnHelper.accessor('primary_contact_email', {
      header: 'Email',
      cell: (info) => <span className="text-muted-foreground">{info.getValue() || '-'}</span>,
    }),
    columnHelper.accessor('credit_period_days', {
      header: 'Credit Period (Days)',
      cell: (info) => <span className="text-center w-full block">{info.getValue() ?? '-'}</span>,
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      cell: (info) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
            info.getValue() === 'active' ? 'bg-green-500 text-white' : 'bg-gray-500 text-white'
          }`}
        >
          {info.getValue() === 'active' ? 'Active' : 'Inactive'}
        </span>
      ),
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: (props) => (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => handleEdit(props.row.original)}>
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDeleteClick(props.row.original)}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    }),
  ];

  const table = useReactTable({
    data: customers,
    columns,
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

      dispatch(
        fetchCustomers({
          page: newPage,
          limit: newLimit,
        })
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="flex items-start justify-between space-y-2">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Customers</h1>
          <p className="text-muted-foreground">Manage your customer database for invoicing</p>
        </div>
        <Button variant="outline" onClick={handleCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add Customer
        </Button>
      </header>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          <p className="font-medium">Error loading customers</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, 'Failed to load customers')}
          </p>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No customers yet</EmptyTitle>
            <EmptyDescription>Add your first customer to start creating invoices</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={handleCreate}>Add Customer</Button>
          </EmptyContent>
        </Empty>
      ) : (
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
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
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
                        <Input {...field} placeholder="Customer name" />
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
                          <SelectItem value="India Billing">India Billing</SelectItem>
                          <SelectItem value="US Billing">US Billing</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="division"
                  rules={{ required: 'Division is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Division *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select division" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Aziro India">Aziro India</SelectItem>
                          <SelectItem value="Aziro US">Aziro US</SelectItem>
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
                                role="combobox"
                                aria-expanded={currencyPopoverOpen}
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
                            className="w-[var(--radix-popover-trigger-width)] p-2"
                          >
                            <div className="space-y-2">
                              {CUSTOMER_CURRENCY_OPTIONS.map((currency) => (
                                <label
                                  key={currency.value}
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
                  name="is_gst_applicable"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-md border px-3 py-2 md:col-span-2">
                      <FormLabel>Apply GST</FormLabel>
                      <FormControl>
                        <Switch
                          checked={isGstApplicable}
                          onCheckedChange={(checked) => {
                            const nextValue = Boolean(checked);
                            setIsGstApplicable(nextValue);
                            field.onChange(nextValue);
                            if (nextValue) {
                              const existingGstPercentage = toTrimmedString(
                                form.getValues('gst_percentage')
                              );
                              if (!existingGstPercentage) {
                                form.setValue('gst_percentage', '18.00');
                              }
                            }
                          }}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                {isGstApplicable && (
                  <FormField
                    control={form.control}
                    name="gst_percentage"
                    rules={{
                      required: 'GST percentage is required',
                      validate: (value) => {
                        const trimmedValue = toTrimmedString(value);
                        if (!trimmedValue) return 'GST percentage is required';
                        if (!/^\d{1,2}(\.\d{1,2})?$/.test(trimmedValue)) {
                          return 'Enter up to 2 digits and 2 decimals (e.g. 18.00)';
                        }
                        const parsedValue = Number(trimmedValue);
                        if (
                          !Number.isFinite(parsedValue) ||
                          parsedValue <= 0 ||
                          parsedValue > 99.99
                        ) {
                          return 'GST percentage must be between 0.01 and 99.99';
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>GST Percentage *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            inputMode="decimal"
                            placeholder="18.00"
                            onChange={(event) => {
                              const nextValue = event.target.value;
                              if (!nextValue || /^\d{0,2}(\.\d{0,2})?$/.test(nextValue)) {
                                field.onChange(nextValue);
                              }
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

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
                          <SelectItem value="Digital">Digital</SelectItem>
                          <SelectItem value="Enterprise">Enterprise</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="credit_period_days"
                  rules={{
                    required: 'Credit period is required',
                    min: { value: 1, message: 'Must be at least 1 day' },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Credit Period (Days) *</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min="1" />
                      </FormControl>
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
                          <SelectTrigger>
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
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">{isEditMode ? 'Update' : 'Create'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
        title="Delete Customer"
        description={`Are you sure you want to delete "${customerToDelete?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        variant="destructive"
      />
    </section>
  );
}
