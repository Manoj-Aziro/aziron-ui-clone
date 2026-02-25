import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Plus, Filter, X } from 'lucide-react';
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
  fetchPayments,
  recordPayment,
  setPagination,
} from '@/redux/slices/paymentSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchInvoices } from '@/redux/slices/invoiceSlice';

import { Button } from '@/components/ui/button';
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
  FormDescription,
} from '@/components/ui/form';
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
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { PaymentMethodBadge } from '@/components/invoice/PaymentMethodBadge';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { DataTablePagination } from '@/components/ui/pagination';
import { getErrorMessage } from '@/lib/getErrorMessage';

const columnHelper = createColumnHelper();

export default function Payments() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { payments, loading, error, pagination } = useSelector((state) => state.payment);
  const { customers } = useSelector((state) => state.customer);
  const { invoices } = useSelector((state) => state.invoice);
  const [sorting, setSorting] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [localFilters, setLocalFilters] = useState({
    customer_id: '',
    payment_method: '',
    date_from: '',
    date_to: '',
  });

  const form = useForm({
    defaultValues: {
      customer_id: '',
      invoice_id: '',
      payment_date: new Date().toISOString().split('T')[0],
      amount: '',
      payment_method: 'Wire Transfer',
      reference_number: '',
      currency: 'INR',
    },
  });

  const watchedCustomerId = form.watch('customer_id');

  useEffect(() => {
    dispatch(fetchPayments({
      page: pagination.page,
      limit: pagination.limit,
      ...localFilters,
    }));
    dispatch(fetchCustomers());
    dispatch(fetchInvoices({ limit: 1000 })); // Load all invoices with high limit to resolve invoice numbers
  }, [dispatch, pagination.page, pagination.limit, localFilters]);

  const handleFilterChange = (key, value) => {
    setLocalFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleApplyFilters = () => {
    dispatch(fetchPayments(localFilters));
  };

  const handleClearFilters = () => {
    const emptyFilters = {
      customer_id: '',
      payment_method: '',
      date_from: '',
      date_to: '',
    };
    setLocalFilters(emptyFilters);
    dispatch(fetchPayments());
  };

  const handleRecordPayment = () => {
    form.reset({
      customer_id: '',
      invoice_id: '',
      payment_date: new Date().toISOString().split('T')[0],
      amount: '',
      payment_method: 'Wire Transfer',
      reference_number: '',
      currency: 'INR',
    });
    setIsDialogOpen(true);
  };

  const onSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      const payload = {
        customer_id: data.customer_id,
        invoice_id: data.invoice_id || null, // If no invoice, it's an advance payment
        payment_date: data.payment_date,
        payment_amount: parseFloat(data.amount),
        payment_method: data.payment_method,
        reference_number: data.reference_number || null,
        currency: data.currency,
      };

      await dispatch(recordPayment(payload)).unwrap();
      toast.success(
        payload.invoice_id
          ? 'Payment recorded successfully'
          : 'Advance payment recorded successfully'
      );
      setIsDialogOpen(false);
      form.reset();
      dispatch(fetchPayments());
    } catch (err) {
      toast.error(err?.message || 'Failed to record payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getCustomerName = (customerId) => {
    const customer = customers.find((c) => c.id === customerId);
    return customer?.name || 'Unknown';
  };

  const getInvoiceNumber = (invoiceId) => {
    if (!invoiceId) return 'Advance Payment';
    const invoice = invoices.find((i) => i.id === invoiceId);
    return invoice?.invoice_number || 'Unknown';
  };

  // Filter invoices by selected customer
  const filteredInvoices = invoices.filter(
    (invoice) => invoice.customer_id === watchedCustomerId
  );

  const columns = [
    columnHelper.accessor('payment_date', {
      header: 'Date',
      cell: (info) => <DateDisplay date={info.getValue()} />,
    }),
    columnHelper.accessor('reference_number', {
      header: 'Reference #',
      cell: (info) => (
        <span className="font-medium">{info.getValue() || '-'}</span>
      ),
    }),
    columnHelper.accessor('customer_id', {
      header: 'Customer',
      cell: (info) => <span className="text-muted-foreground">{getCustomerName(info.getValue())}</span>,
    }),
    columnHelper.accessor('invoice_id', {
      header: 'Invoice #',
      cell: (info) => {
        const invoiceId = info.getValue();
        const normalizedInvoiceId =
          invoiceId == null ? '' : String(invoiceId).trim();
        const hasValidInvoiceId =
          normalizedInvoiceId !== '' &&
          normalizedInvoiceId !== 'undefined' &&
          normalizedInvoiceId !== 'null';
        const invoiceNumber = getInvoiceNumber(invoiceId);

        if (hasValidInvoiceId) {
          return (
            <button
              onClick={() => navigate(`/invoices/${normalizedInvoiceId}`)}
              className="font-medium text-az-primary hover:underline"
            >
              {invoiceNumber}
            </button>
          );
        }
        return <span className="text-muted-foreground italic">{invoiceNumber}</span>;
      },
    }),
    columnHelper.accessor('payment_amount', {
      header: 'Amount',
      cell: (info) => (
        <CurrencyDisplay
          amount={info.getValue()}
          currency={info.row.original.currency}
        />
      ),
    }),
    columnHelper.accessor('payment_method', {
      header: 'Method',
      cell: (info) => <PaymentMethodBadge method={info.getValue()} />,
    }),
    columnHelper.display({
      id: 'status',
      header: 'Status',
      cell: () => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500 text-white">
          Received
        </span>
      ),
    }),
  ];

  const table = useReactTable({
    data: payments,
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

      dispatch(
        setPagination({
          page: newPagination.pageIndex + 1,
          limit: newPagination.pageSize,
        })
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Payments</h1>
          <p className="text-muted-foreground">
            Record and track customer payments
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={showFilters ? 'default' : 'outline'}
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-4 w-4 mr-2" />
            {showFilters ? 'Hide Filters' : 'Show Filters'}
          </Button>
          <Button variant="outline" onClick={handleRecordPayment}>
            <Plus className="h-4 w-4 mr-2" />
            Record Payment
          </Button>
        </div>
      </header>

      {/* Filter Bar */}
      {showFilters && (
        <div className="rounded-lg border bg-card p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Customer</label>
              <EntitySearchSelect
                value={localFilters.customer_id}
                onValueChange={(value) => handleFilterChange('customer_id', value)}
                placeholder="All Customers"
                searchPlaceholder="Search customer..."
                emptyText="No customers found"
                options={[
                  { value: '', label: 'All Customers' },
                  ...customers.map((customer) => ({
                    value: customer.id,
                    label: customer.name,
                  })),
                ]}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Payment Method</label>
              <Select
                value={localFilters.payment_method}
                onValueChange={(value) => handleFilterChange('payment_method', value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All Methods" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Methods</SelectItem>
                  <SelectItem value="Wire Transfer">Wire Transfer</SelectItem>
                  <SelectItem value="ACH">ACH</SelectItem>
                  <SelectItem value="Check">Check</SelectItem>
                  <SelectItem value="Cash">Cash</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Date From</label>
              <Input
                type="date"
                value={localFilters.date_from}
                onChange={(e) => handleFilterChange('date_from', e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Date To</label>
              <Input
                type="date"
                value={localFilters.date_to}
                onChange={(e) => handleFilterChange('date_to', e.target.value)}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={handleApplyFilters}>Apply Filters</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              <X className="h-4 w-4 mr-2" />
              Clear Filters
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
          <p className="font-medium">Error loading payments</p>
          <p className="text-sm text-destructive/80">{getErrorMessage(error, 'Failed to load payments')}</p>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : payments.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No payments recorded yet</EmptyTitle>
            <EmptyDescription>
              {Object.values(localFilters).some(v => v)
                ? 'Try adjusting your filters to see more results'
                : 'Record your first payment to start tracking received funds'}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {Object.values(localFilters).some(v => v) ? (
              <Button onClick={handleClearFilters}>Clear Filters</Button>
            ) : (
              <Button onClick={handleRecordPayment}>Record Payment</Button>
            )}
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

      {/* Record Payment Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              Enter payment details and optionally link it to an invoice.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="customer_id"
                  rules={{ required: 'Customer is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Customer *</FormLabel>
                      <FormControl>
                        <EntitySearchSelect
                          value={field.value}
                          onValueChange={field.onChange}
                          placeholder="Select customer"
                          searchPlaceholder="Search customer..."
                          emptyText="No customers found"
                          options={customers.map((customer) => ({
                            value: customer.id,
                            label: customer.name,
                          }))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="invoice_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Invoice (Optional)</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={!watchedCustomerId}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select invoice or leave blank" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="">Advance Payment (No Invoice)</SelectItem>
                          {filteredInvoices.map((invoice) => (
                            <SelectItem key={invoice.id} value={invoice.id}>
                              {invoice.invoice_number} - Outstanding:{' '}
                              {invoice.currency === 'INR' ? '₹' : '$'}
                              {invoice.outstanding_amount.toFixed(2)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Leave blank to record as advance payment
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="payment_date"
                  rules={{ required: 'Payment date is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Payment Date *</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="currency"
                  rules={{ required: 'Currency is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Currency *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select currency" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="INR">INR (₹)</SelectItem>
                          <SelectItem value="USD">USD ($)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="amount"
                  rules={{
                    required: 'Amount is required',
                    validate: (value) => {
                      const num = parseFloat(value);
                      if (isNaN(num) || num <= 0) {
                        return 'Amount must be a positive number';
                      }
                      return true;
                    },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount *</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="payment_method"
                  rules={{ required: 'Payment method is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Payment Method *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select method" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Wire Transfer">Wire Transfer</SelectItem>
                          <SelectItem value="ACH">ACH</SelectItem>
                          <SelectItem value="Check">Check</SelectItem>
                          <SelectItem value="Cash">Cash</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="reference_number"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Reference Number (Optional)</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Transaction reference or check number" />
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
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Recording...' : 'Record Payment'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
