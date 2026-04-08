import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Filter, X } from 'lucide-react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';

import { fetchPayments, setPagination } from '@/redux/slices/paymentSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchInvoices } from '@/redux/slices/invoiceSlice';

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
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { PaymentMethodBadge } from '@/components/invoice/PaymentMethodBadge';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { DataTablePagination } from '@/components/ui/pagination';
import { useFilterState } from '@/hooks/useFilterState';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { findEntityNameById } from './shared/entityLookup';
import { normalizeEntityId } from './shared/invoiceIdentity';

const columnHelper = createColumnHelper();
const INITIAL_PAYMENT_FILTERS = {
  customer_id: '',
  payment_method: '',
  date_from: '',
  date_to: '',
};

export default function Payments() {
  const { t } = useTranslation(['invoice-payments', 'invoice-common']);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { payments, loading, error, pagination } = useSelector((state) => state.payment);
  const { allCustomers } = useSelector((state) => state.customer);
  const { invoices } = useSelector((state) => state.invoice);
  const [sorting, setSorting] = useState([]);
  const [showFilters, setShowFilters] = useState(true);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_PAYMENT_FILTERS);
  const {
    filters: localFilters,
    setFilter,
    resetFilters,
  } = useFilterState(INITIAL_PAYMENT_FILTERS);

  useEffect(() => {
    dispatch(fetchAllCustomers());
    dispatch(fetchInvoices({ limit: 1000 })); // Load all invoices with high limit to resolve invoice numbers
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchPayments({
        page: pagination.page,
        limit: pagination.limit,
        ...appliedFilters,
      })
    );
  }, [dispatch, pagination.page, pagination.limit, appliedFilters]);

  const handleApplyFilters = () => {
    setAppliedFilters(localFilters);
    dispatch(
      setPagination({
        page: 1,
        limit: pagination.limit,
      })
    );
  };

  const handleClearFilters = () => {
    resetFilters();
    setAppliedFilters(INITIAL_PAYMENT_FILTERS);
    dispatch(
      setPagination({
        page: 1,
        limit: pagination.limit,
      })
    );
  };

  const getPaymentCustomerName = (payment) => {
    return payment?.customer?.name || findEntityNameById(allCustomers, payment?.customer_id);
  };

  const getPaymentInvoiceNumber = (payment) => {
    if (!payment?.invoice_id && !payment?.invoice?.invoice_number) return 'Advance Payment';

    const nestedInvoiceNumber = payment?.invoice?.invoice_number;
    if (nestedInvoiceNumber) return nestedInvoiceNumber;

    const invoice = invoices.find((entry) => entry.id === payment?.invoice_id);
    if (invoice?.invoice_number) return invoice.invoice_number;

    const allocatedInvoiceNumber = payment?.allocations?.find(
      (allocation) => allocation?.invoice?.invoice_number
    )?.invoice?.invoice_number;

    return allocatedInvoiceNumber || 'Unknown';
  };

  const getPaymentInvoiceId = (payment) =>
    normalizeEntityId(
      payment?.invoice?.id ||
        payment?.invoice_id ||
        payment?.allocations?.find((allocation) => allocation?.invoice_id)?.invoice_id
    );

  const getPaymentCurrency = (payment) => {
    return (
      payment?.currency ||
      payment?.invoice?.currency ||
      payment?.allocations?.find((allocation) => allocation?.invoice?.currency)?.invoice?.currency
    );
  };

  const columns = [
    columnHelper.accessor('payment_date', {
      header: () => <div>Date</div>,
      cell: (info) => <DateDisplay date={info.getValue()} />,
    }),
    columnHelper.accessor('reference_number', {
      header: () => <div>Reference #</div>,
      cell: (info) => <span className="font-medium">{info.getValue() || '-'}</span>,
    }),
    columnHelper.display({
      id: 'customer',
      header: () => <div>Customer</div>,
      cell: (info) => (
        <span className="block truncate text-muted-foreground">
          {getPaymentCustomerName(info.row.original)}
        </span>
      ),
    }),
    columnHelper.display({
      id: 'invoice_number',
      header: () => <div>Invoice #</div>,
      cell: (info) => {
        const payment = info.row.original;
        const normalizedInvoiceId = getPaymentInvoiceId(payment);
        const invoiceNumber = getPaymentInvoiceNumber(payment);

        if (normalizedInvoiceId) {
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
      header: () => <div className="text-center">Amount</div>,
      cell: (info) => (
        <div className="text-center">
          <CurrencyDisplay
            amount={info.getValue()}
            currency={getPaymentCurrency(info.row.original)}
          />
        </div>
      ),
    }),
    columnHelper.accessor('payment_method', {
      header: () => <div className="text-center">Method</div>,
      cell: (info) => (
        <div className="flex justify-center">
          <PaymentMethodBadge method={info.getValue()} />
        </div>
      ),
    }),
    columnHelper.display({
      id: 'status',
      header: () => <div className="w-[120px] text-center">Status</div>,
      cell: () => (
        <div className="flex justify-center">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500 text-white">
            Received
          </span>
        </div>
      ),
    }),
  ];

  const table = useReactTable({
    data: payments,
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
      <InvoicePageHeader
        title={t('payments.title')}
        description={t('payments.subtitle')}
        actions={
          <Button
            variant={showFilters ? 'default' : 'outline'}
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="h-4 w-4 mr-2" />
            {showFilters ? t('payments.hideFilters') : t('payments.showFilters')}
          </Button>
        }
      />

      <InvoiceFilterCard
        visible={showFilters}
        actions={
          <>
            <Button onClick={handleApplyFilters}>{t('payments.applyFilters')}</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              <X className="h-4 w-4 mr-2" />
              {t('payments.clearFilters')}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t('payments.filters.customer')}</label>
            <EntitySearchSelect
              value={localFilters.customer_id}
              onValueChange={(value) => setFilter('customer_id', value)}
              placeholder={t('payments.filters.allCustomers')}
              searchPlaceholder={t('payments.filters.searchCustomer')}
              emptyText={t('payments.filters.noCustomers')}
              options={[
                { value: '', label: t('payments.filters.allCustomers') },
                ...allCustomers.map((customer) => ({
                  value: customer.id,
                  label: customer.name,
                })),
              ]}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t('payments.filters.paymentMethod')}
            </label>
            <Select
              value={localFilters.payment_method}
              onValueChange={(value) => setFilter('payment_method', value)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('payments.filters.allMethods')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t('payments.filters.allMethods')}</SelectItem>
                <SelectItem value="Wire Transfer">
                  {t('payments.methods.wireTransfer')}
                </SelectItem>
                <SelectItem value="ACH">{t('payments.methods.ach')}</SelectItem>
                <SelectItem value="Check">{t('payments.methods.check')}</SelectItem>
                <SelectItem value="Cash">{t('payments.methods.cash')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('payments.filters.dateFrom')}</label>
            <Input
              type="date"
              value={localFilters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('payments.filters.dateTo')}</label>
            <Input
              type="date"
              value={localFilters.date_to}
              onChange={(e) => setFilter('date_to', e.target.value)}
            />
          </div>
        </div>
      </InvoiceFilterCard>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
          <p className="font-medium">{t('payments.errors.loadingTitle')}</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, t('payments.errors.loadingDescription'))}
          </p>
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
              {Object.values(localFilters).some((v) => v)
                ? 'Try adjusting your filters to see more results'
                : 'Record your first payment to start tracking received funds'}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {Object.values(localFilters).some((v) => v) ? (
              <Button onClick={handleClearFilters}>Clear Filters</Button>
            ) : null}
          </EmptyContent>
        </Empty>
      ) : (
        <div className="rounded-md border bg-card">
          <div className="overflow-x-auto">
            <Table className="min-w-[720px] sm:min-w-[900px]">
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <TableHead
                        key={header.id}
                        className={header.column.id === 'payment_amount' ? 'text-right' : ''}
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
                        className={cell.column.id === 'payment_amount' ? 'text-right' : ''}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DataTablePagination table={table} />
        </div>
      )}
    </section>
  );
}
