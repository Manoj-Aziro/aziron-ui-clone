import { useState, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Plus, Filter, X, Upload } from 'lucide-react';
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
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';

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
import CsvExportButton from '@/components/ui/CSVExportButton';

const columnHelper = createColumnHelper();
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };
const DEFAULT_INVOICE_LIST_SORT = '-created_at';
const INITIAL_INVOICE_FILTERS = {
  status: '',
  customer_id: '',
  project_id: '',
  division: '',
  team: '',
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

const getCreatedAtTimestamp = (invoice) => {
  const createdAtValue = invoice?.created_at;
  if (!createdAtValue) return 0;

  const timestamp = new Date(createdAtValue).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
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

export default function InvoiceList() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { invoices, loading, error, pagination, filters } = useSelector((state) => state.invoice);
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);
  const [sorting, setSorting] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const {
    filters: localFilters,
    setFilter,
    replaceFilters,
  } = useFilterState(INITIAL_INVOICE_FILTERS);

  useEffect(() => {
    dispatch(fetchInvoices(withInvoiceListSort({ ...filters, page: 1, limit: 25 })));
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
    // Initial list load intentionally reuses the persisted Redux filters only once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const handleApplyFilters = () => {
    dispatch(setFilters(localFilters));
    dispatch(
      fetchInvoices(withInvoiceListSort({ ...localFilters, page: 1, limit: pagination.limit }))
    );
  };

  const handleClearFilters = () => {
    replaceFilters(INITIAL_INVOICE_FILTERS);
    dispatch(setFilters(INITIAL_INVOICE_FILTERS));
    dispatch(fetchInvoices(withInvoiceListSort({ page: 1, limit: pagination.limit })));
  };

  const handleView = (invoice) => {
    const invoiceId = resolveInvoiceId(invoice);
    if (!invoiceId) {
      toast.error('Invoice ID is missing for this record');
      return;
    }
    navigate(`/invoices/${invoiceId}`);
  };

  const handleEdit = (invoice) => {
    const invoiceId = resolveInvoiceId(invoice);
    if (!invoiceId) {
      toast.error('Invoice ID is missing for this record');
      return;
    }
    navigate(`/invoices/${invoiceId}/edit`);
  };

  const sortedInvoices = useMemo(
    () =>
      [...invoices].sort((a, b) => {
        const createdAtDiff = getCreatedAtTimestamp(b) - getCreatedAtTimestamp(a);
        if (createdAtDiff !== 0) return createdAtDiff;

        const invoiceDateDiff =
          (parseInvoiceDate(b?.invoice_date)?.getTime() || 0) -
          (parseInvoiceDate(a?.invoice_date)?.getTime() || 0);
        if (invoiceDateDiff !== 0) return invoiceDateDiff;

        return String(b?.invoice_number || '').localeCompare(String(a?.invoice_number || ''));
      }),
    [invoices]
  );

  const csvData = useMemo(() => {
    return (sortedInvoices || []).map((invoice) => ({
      'Invoice Number': invoice.invoice_number || '',
      'Invoice Date': invoice.invoice_date
        ? new Date(invoice.invoice_date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '',
      Customer: invoice.customer?.name || '',
      Project: invoice.project?.name || '',
      Month: invoice.month || '',
      'Invoiced Until': invoice.invoiced_until
        ? new Date(invoice.invoiced_until).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '',
      'PO Number': invoice.po_number || '',
      'Number of Resources': invoice.num_resources || '',
      Currency: invoice.currency || '',
      'Gross Revenue': parseDecimalInputOrZero(
        invoice.gross_revenue ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'Reimbursement Amount': parseDecimalInputOrZero(
        invoice.reimbursement_amount ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'GST Amount': parseDecimalInputOrZero(invoice.gst_amount ?? 0, MONEY_INPUT_OPTIONS).toFixed(
        2
      ),
      'Total Invoice Value': parseDecimalInputOrZero(
        invoice.total_invoice_value ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'Credit Period (Days)': invoice.credit_period_days || '',
      'Revenue (USD)': parseDecimalInputOrZero(
        invoice.revenue_usd ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'Team Category': invoice.team_category || '',
      'Billing Book': invoice.billing_book || '',
      Division: invoice.division || '',
      Status: invoice.status || '',
      Remarks: invoice.remarks || '',
      'Sale Value': parseDecimalInputOrZero(invoice.sale_value ?? 0, MONEY_INPUT_OPTIONS).toFixed(
        2
      ),
      'Aging Bracket': invoice.aging_bracket || '',
      'Due Date': invoice.due_date
        ? new Date(invoice.due_date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '',
      'Received Amount': parseDecimalInputOrZero(
        invoice.received_amount ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'Total Amount': parseDecimalInputOrZero(
        invoice.total_amount ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'Outstanding Amount': parseDecimalInputOrZero(
        invoice.outstanding_amount ?? 0,
        MONEY_INPUT_OPTIONS
      ).toFixed(2),
      'Created By': invoice.created_by || '',
      'Updated By': invoice.updated_by || '',
      'Created At': invoice.created_at
        ? new Date(invoice.created_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '',
      'Updated At': invoice.updated_at
        ? new Date(invoice.updated_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '',
    }));
  }, [sortedInvoices]);

  const columns = [
    columnHelper.accessor('invoice_number', {
      header: 'Invoice #',
      cell: (info) => (
        <button
          onClick={() => handleView(info.row.original)}
          className="font-medium text-az-primary hover:underline"
        >
          {info.getValue()}
        </button>
      ),
    }),
    columnHelper.accessor('invoice_date', {
      header: 'Date',
      cell: (info) => <DateDisplay date={info.getValue()} />,
    }),
    columnHelper.accessor((row) => getInvoiceCustomerName(row, customers), {
      id: 'customer_name',
      header: 'Customer',
      cell: (info) => <span className="text-muted-foreground">{info.getValue()}</span>,
    }),
    columnHelper.accessor((row) => getInvoiceProjectName(row, projects), {
      id: 'project_name',
      header: 'Project',
      cell: (info) => <span className="text-muted-foreground">{info.getValue()}</span>,
    }),
    columnHelper.accessor((row) => getInvoiceTotalAmount(row), {
      id: 'total_amount',
      header: 'Amount',
      cell: (info) => (
        <CurrencyDisplay amount={info.getValue()} currency={info.row.original.currency} />
      ),
    }),
    columnHelper.accessor((row) => getInvoiceOutstandingAmount(row), {
      id: 'outstanding_amount',
      header: 'Outstanding',
      cell: (info) => (
        <CurrencyDisplay amount={info.getValue()} currency={info.row.original.currency} />
      ),
    }),
    columnHelper.accessor((row) => getInvoiceAgeDays(row), {
      id: 'aging',
      header: 'Aging',
      cell: (info) => renderAgingValue(info.getValue()),
      enableSorting: false,
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      cell: (info) => <InvoiceStatusBadge status={info.getValue()} />,
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: (props) => (
        <InvoiceTableActions
          invoice={props.row.original}
          onView={() => handleView(props.row.original)}
          onEdit={() => handleEdit(props.row.original)}
        />
      ),
    }),
  ];

  const table = useReactTable({
    data: sortedInvoices,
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

      // Fetch invoices with new pagination
      dispatch(fetchInvoices(withInvoiceListSort({ ...filters, page: newPage, limit: newLimit })));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title="Invoices"
        description="Manage and track all customer invoices"
        actions={
          <>
            <Button
              variant={showFilters ? 'default' : 'outline'}
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="h-4 w-4 mr-2" />
              {showFilters ? 'Hide Filters' : 'Show Filters'}
            </Button>
            <Button variant="outline" onClick={() => setBulkUploadOpen(true)}>
              <Upload className="h-4 w-4 mr-2" />
              Bulk Upload
            </Button>
            <Button variant="outline" onClick={() => navigate('/invoices/create')}>
              <Plus className="h-4 w-4 mr-2" />
              Create Invoice
            </Button>

            <CsvExportButton data={csvData} filename="invoices.csv" />
          </>
        }
      />

      <InvoiceFilterCard
        visible={showFilters}
        actions={
          <>
            <Button onClick={handleApplyFilters}>Apply Filters</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              <X className="h-4 w-4 mr-2" />
              Clear Filters
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Status</label>
            <Select
              value={localFilters.status}
              onValueChange={(value) => setFilter('status', value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="finalized">Finalized</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="voided">Voided</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Customer</label>
            <EntitySearchSelect
              value={localFilters.customer_id}
              onValueChange={(value) => setFilter('customer_id', value)}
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
            <label className="text-sm font-medium">Project</label>
            <EntitySearchSelect
              value={localFilters.project_id}
              onValueChange={(value) => setFilter('project_id', value)}
              placeholder="All Projects"
              searchPlaceholder="Search project..."
              emptyText="No projects found"
              options={[
                { value: '', label: 'All Projects' },
                ...projects.map((project) => ({
                  value: project.id,
                  label: project.name,
                })),
              ]}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Division</label>
            <Select
              value={localFilters.division}
              onValueChange={(value) => setFilter('division', value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Divisions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Divisions</SelectItem>
                <SelectItem value="Aziro India">Aziro India</SelectItem>
                <SelectItem value="Aziro US">Aziro US</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Team</label>
            <Input
              placeholder="Team name"
              value={localFilters.team}
              onChange={(e) => setFilter('team', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Date From</label>
            <Input
              type="date"
              value={localFilters.date_from}
              onChange={(e) => setFilter('date_from', e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Date To</label>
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
          <p className="font-medium">Error loading invoices</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, 'Failed to load invoices')}
          </p>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : invoices.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No invoices found</EmptyTitle>
            <EmptyDescription>
              {Object.values(localFilters).some((v) => v)
                ? 'Try adjusting your filters to see more results'
                : 'Create your first invoice to start tracking revenue'}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {Object.values(localFilters).some((v) => v) ? (
              <Button onClick={handleClearFilters}>Clear Filters</Button>
            ) : (
              <Button onClick={() => navigate('/invoices/create')}>Create Invoice</Button>
            )}
          </EmptyContent>
        </Empty>
      ) : (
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
      )}
      <BulkInvoiceUploadDialog
        open={bulkUploadOpen}
        onOpenChange={setBulkUploadOpen}
        onSuccess={() =>
          dispatch(
            fetchInvoices(withInvoiceListSort({ ...filters, page: 1, limit: pagination.limit }))
          )
        }
      />
    </section>
  );
}
