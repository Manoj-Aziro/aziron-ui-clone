import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Plus, ArrowRight } from 'lucide-react';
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

import { fetchAdvancePayments, allocatePayment } from '@/redux/slices/paymentSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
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
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
} from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { PaymentMethodBadge } from '@/components/invoice/PaymentMethodBadge';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { DataTablePagination } from '@/components/ui/pagination';
import { parseDecimalInput } from '@/lib/decimalInput';
import { getErrorMessage } from '@/lib/getErrorMessage';

const columnHelper = createColumnHelper();
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };
const ADVANCE_PAYMENT_SKELETON_KEYS = [
  'advance-payment-skeleton-1',
  'advance-payment-skeleton-2',
  'advance-payment-skeleton-3',
  'advance-payment-skeleton-4',
  'advance-payment-skeleton-5',
];

const renderPaymentDateCell = (info) => <DateDisplay date={info.getValue()} />;

const renderReferenceNumberCell = (info) => (
  <span className="font-medium">{info.getValue() || '-'}</span>
);

const renderPaymentMethodCell = (info) => <PaymentMethodBadge method={info.getValue()} />;

const renderPaymentAmountCell = (info) => (
  <CurrencyDisplay amount={info.getValue()} currency={info.row.original.currency} />
);

const renderAllocatedAmountCell = (info) => (
  <CurrencyDisplay amount={info.getValue() || 0} currency={info.row.original.currency} />
);

const renderAvailableAmountCell = ({ row }) => {
  const total = row.original.payment_amount;
  const allocated = row.original.allocated_amount || 0;
  const available = total - allocated;
  return <CurrencyDisplay amount={available} currency={row.original.currency} />;
};

const renderAllocateActionCell = ({ row }, handleAllocate) => {
  const total = row.original.payment_amount;
  const allocated = row.original.allocated_amount || 0;
  const hasAvailable = total > allocated;

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => handleAllocate(row.original)}
      disabled={!hasAvailable}
    >
      <ArrowRight className="h-4 w-4 mr-2" />
      Allocate
    </Button>
  );
};

const createAdvancePaymentColumns = (handleAllocate) => [
  columnHelper.accessor('payment_date', {
    header: 'Date',
    cell: renderPaymentDateCell,
  }),
  columnHelper.accessor('reference_number', {
    header: 'Reference #',
    cell: renderReferenceNumberCell,
  }),
  columnHelper.accessor('payment_method', {
    header: 'Method',
    cell: renderPaymentMethodCell,
  }),
  columnHelper.accessor('payment_amount', {
    header: 'Total Amount',
    cell: renderPaymentAmountCell,
  }),
  columnHelper.accessor('allocated_amount', {
    header: 'Allocated',
    cell: renderAllocatedAmountCell,
  }),
  columnHelper.display({
    id: 'available',
    header: 'Available',
    cell: renderAvailableAmountCell,
  }),
  columnHelper.display({
    id: 'actions',
    header: 'Actions',
    cell: (context) => renderAllocateActionCell(context, handleAllocate),
  }),
];

const renderAdvancePaymentResults = ({
  advancePayments,
  loading,
  navigate,
  selectedCustomer,
  table,
}) => {
  if (loading) {
    return (
      <div className="space-y-3">
        {ADVANCE_PAYMENT_SKELETON_KEYS.map((key) => (
          <Skeleton key={key} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (advancePayments.length === 0) {
    return (
      <Empty className="border border-dashed border-border/70 bg-card/50">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Plus className="h-10 w-10 text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle>No advance payments</EmptyTitle>
          <EmptyDescription>
            {selectedCustomer?.name} has no advance payments available for allocation
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={() => navigate('/payments')}>Record Payment</Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <>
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
      <DataTablePagination table={table} />
    </>
  );
};

const getAllocationSubmitLabel = (isSubmitting, allocationsLength) => {
  if (isSubmitting) {
    return 'Allocating...';
  }

  return `Allocate to ${allocationsLength} Invoice(s)`;
};

export default function AdvancePayments() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { advancePayments, loading, error } = useSelector((state) => state.payment);
  const { allCustomers } = useSelector((state) => state.customer);
  const { invoices } = useSelector((state) => state.invoice);
  const [sorting, setSorting] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [allocations, setAllocations] = useState([]);

  const form = useForm({
    defaultValues: {
      invoice_id: '',
      amount: '',
    },
  });

  useEffect(() => {
    dispatch(fetchAllCustomers());
  }, [dispatch]);

  useEffect(() => {
    if (selectedCustomerId) {
      dispatch(fetchAdvancePayments(selectedCustomerId));
      dispatch(fetchInvoices({ customer_id: selectedCustomerId, status: 'finalized' }));
    }
  }, [dispatch, selectedCustomerId]);

  const handleAllocate = (payment) => {
    setSelectedPayment(payment);
    setAllocations([]);
    form.reset({
      invoice_id: '',
      amount: '',
    });
    setIsDialogOpen(true);
  };

  const handleAddAllocation = () => {
    const invoiceId = form.getValues('invoice_id');
    const amount = parseDecimalInput(form.getValues('amount'), MONEY_INPUT_OPTIONS);

    if (!invoiceId || Number.isNaN(amount) || amount <= 0) {
      toast.error('Please select an invoice and enter a valid amount');
      return;
    }

    const invoice = invoices.find((i) => i.id === invoiceId);
    if (!invoice) {
      toast.error('Invoice not found');
      return;
    }

    // Check if invoice already in allocations
    if (allocations.some((a) => a.invoice_id === invoiceId)) {
      toast.error('Invoice already added to allocations');
      return;
    }

    // Check if amount exceeds outstanding
    if (amount > invoice.outstanding_amount) {
      toast.error('Amount exceeds invoice outstanding balance');
      return;
    }

    // Check if total allocation exceeds available
    const totalAllocated = allocations.reduce((sum, a) => sum + a.amount, 0);
    const availableAmount =
      selectedPayment.payment_amount - (selectedPayment.allocated_amount || 0);

    if (totalAllocated + amount > availableAmount) {
      toast.error('Total allocation exceeds available advance payment amount');
      return;
    }

    setAllocations([
      ...allocations,
      {
        invoice_id: invoiceId,
        invoice_number: invoice.invoice_number,
        outstanding: invoice.outstanding_amount,
        amount,
      },
    ]);

    form.reset({
      invoice_id: '',
      amount: '',
    });
  };

  const handleRemoveAllocation = (invoiceId) => {
    setAllocations(allocations.filter((a) => a.invoice_id !== invoiceId));
  };

  const onSubmit = async () => {
    if (allocations.length === 0) {
      toast.error('Please add at least one allocation');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        id: selectedPayment.id,
        allocations: allocations.map((a) => ({
          invoice_id: a.invoice_id,
          amount: a.amount,
        })),
      };

      await dispatch(allocatePayment(payload)).unwrap();
      toast.success('Payment allocated successfully');
      setIsDialogOpen(false);
      setAllocations([]);
      dispatch(fetchAdvancePayments(selectedCustomerId));
    } catch (err) {
      toast.error(err?.message || 'Failed to allocate payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCustomer = allCustomers.find((c) => c.id === selectedCustomerId);
  const availableAmount = selectedPayment
    ? selectedPayment.payment_amount - (selectedPayment.allocated_amount || 0)
    : 0;
  const totalAllocated = allocations.reduce((sum, a) => sum + a.amount, 0);
  const remainingAvailable = availableAmount - totalAllocated;
  const hasSelectedCustomer = Boolean(selectedCustomerId);

  // Filter out already allocated invoices
  const availableInvoices = invoices.filter(
    (invoice) =>
      invoice.outstanding_amount > 0 && !allocations.some((a) => a.invoice_id === invoice.id)
  );

  const columns = createAdvancePaymentColumns(handleAllocate);

  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 10,
  });

  const table = useReactTable({
    data: advancePayments,
    columns,
    state: {
      sorting,
      pagination,
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Advance Payments</h1>
          <p className="text-muted-foreground">Allocate advance payments to outstanding invoices</p>
        </div>
      </header>

      {/* Customer Selector */}
      <div className="rounded-lg border bg-card p-4">
        <div className="max-w-md">
          <span className="text-sm font-medium mb-2 block">Select Customer</span>
          <EntitySearchSelect
            value={selectedCustomerId}
            onValueChange={setSelectedCustomerId}
            placeholder="Choose a customer to view advance payments"
            searchPlaceholder="Search customer..."
            emptyText="No customers found"
            options={allCustomers.map((customer) => ({
              value: customer.id,
              label: customer.name,
            }))}
          />
        </div>
      </div>

      {hasSelectedCustomer ? (
        <>
          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
              <p className="font-medium">Error loading advance payments</p>
              <p className="text-sm text-destructive/80">
                {getErrorMessage(error, 'Failed to load advance payments')}
              </p>
            </div>
          )}

          {renderAdvancePaymentResults({
            advancePayments,
            loading,
            navigate,
            selectedCustomer,
            table,
          })}
        </>
      ) : (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>Select a customer</EmptyTitle>
            <EmptyDescription>
              Choose a customer above to view their advance payments and allocate them to invoices
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {/* Allocation Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Allocate Advance Payment</DialogTitle>
            <DialogDescription>
              Allocate available advance payment amounts to one or more invoices.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Payment Info */}
            <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Payment Date:</span>
                <DateDisplay date={selectedPayment?.payment_date} />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total Payment:</span>
                <CurrencyDisplay
                  amount={selectedPayment?.payment_amount || 0}
                  currency={selectedPayment?.currency}
                />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Already Allocated:</span>
                <CurrencyDisplay
                  amount={selectedPayment?.allocated_amount || 0}
                  currency={selectedPayment?.currency}
                />
              </div>
              <div className="flex justify-between text-sm font-medium pt-2 border-t">
                <span>Available to Allocate:</span>
                <CurrencyDisplay amount={remainingAvailable} currency={selectedPayment?.currency} />
              </div>
            </div>

            {/* Add Allocation Form */}
            <Form {...form}>
              <div className="space-y-4">
                <h3 className="font-medium">Add Allocation</h3>
                <div className="grid grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="invoice_id"
                    render={({ field }) => (
                      <FormItem className="col-span-2">
                        <FormLabel>Invoice</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select invoice" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {availableInvoices.map((invoice) => (
                              <SelectItem key={invoice.id} value={invoice.id}>
                                {invoice.invoice_number} - Outstanding:{' '}
                                {invoice.currency === 'INR' ? '₹' : '$'}
                                {invoice.outstanding_amount.toFixed(2)}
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
                    name="amount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Amount</FormLabel>
                        <FormControl>
                          <Input {...field} type="text" inputMode="decimal" placeholder="0.00" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <Button type="button" variant="outline" onClick={handleAddAllocation}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add to Allocation
                </Button>
              </div>
            </Form>

            {/* Allocation List */}
            {allocations.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-medium">Allocations to Apply</h3>
                <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice</TableHead>
                        <TableHead>Outstanding</TableHead>
                        <TableHead>Allocating</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allocations.map((allocation) => (
                        <TableRow key={allocation.invoice_id}>
                          <TableCell className="font-medium">{allocation.invoice_number}</TableCell>
                          <TableCell>
                            <CurrencyDisplay
                              amount={allocation.outstanding}
                              currency={selectedPayment?.currency}
                            />
                          </TableCell>
                          <TableCell>
                            <CurrencyDisplay
                              amount={allocation.amount}
                              currency={selectedPayment?.currency}
                            />
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveAllocation(allocation.invoice_id)}
                            >
                              Remove
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow>
                        <TableCell colSpan={2} className="font-medium">
                          Total Allocating:
                        </TableCell>
                        <TableCell className="font-medium">
                          <CurrencyDisplay
                            amount={totalAllocated}
                            currency={selectedPayment?.currency}
                          />
                        </TableCell>
                        <TableCell></TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={onSubmit} disabled={isSubmitting || allocations.length === 0}>
              {getAllocationSubmitLabel(isSubmitting, allocations.length)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
