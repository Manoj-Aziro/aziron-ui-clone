import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Plus, Filter, X } from 'lucide-react';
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
  fetchInvoices,
  setFilters,
  setPagination,
  submitInvoice,
  approveInvoice,
  finalizeInvoice,
  voidInvoice,
} from '@/redux/slices/invoiceSlice';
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
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia } from '@/components/ui/empty';
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoiceTableActions } from '@/components/invoice/InvoiceTableActions';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { DataTablePagination } from '@/components/ui/pagination';
import { getErrorMessage } from '@/lib/getErrorMessage';

const columnHelper = createColumnHelper();

const resolveInvoiceId = (invoice) => {
  const candidate = invoice?.id ?? invoice?.invoice_id;
  if (candidate == null) return null;

  const normalized = String(candidate).trim();
  if (!normalized || normalized === 'undefined' || normalized === 'null') {
    return null;
  }

  return normalized;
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

export default function InvoiceList() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { invoices, loading, error, pagination, filters } = useSelector((state) => state.invoice);
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);
  const [sorting, setSorting] = useState([]);
  const [showFilters, setShowFilters] = useState(false);

  const [localFilters, setLocalFilters] = useState({
    status: '',
    customer_id: '',
    project_id: '',
    division: '',
    team: '',
    date_from: '',
    date_to: '',
  });

  useEffect(() => {
    dispatch(fetchInvoices({ ...filters, page: 1, limit: 25 }));
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
  }, [dispatch]);

  const handleFilterChange = (key, value) => {
    setLocalFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleApplyFilters = () => {
    dispatch(setFilters(localFilters));
    dispatch(fetchInvoices({ ...localFilters, page: 1, limit: pagination.limit }));
  };

  const handleClearFilters = () => {
    const emptyFilters = {
      status: '',
      customer_id: '',
      project_id: '',
      division: '',
      team: '',
      date_from: '',
      date_to: '',
    };
    setLocalFilters(emptyFilters);
    dispatch(setFilters(emptyFilters));
    dispatch(fetchInvoices({ page: 1, limit: pagination.limit }));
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

  const handleSubmit = async (invoice) => {
    try {
      const invoiceId = resolveInvoiceId(invoice);
      if (!invoiceId) throw new Error('Invoice ID is missing for this record');

      await dispatch(submitInvoice(invoiceId)).unwrap();
      toast.success('Invoice submitted for approval');
      dispatch(fetchInvoices({ ...filters, page: pagination.page, limit: pagination.limit }));
    } catch (err) {
      toast.error(err?.message || 'Failed to submit invoice');
    }
  };

  const handleApprove = async (invoice) => {
    try {
      const invoiceId = resolveInvoiceId(invoice);
      if (!invoiceId) throw new Error('Invoice ID is missing for this record');

      await dispatch(approveInvoice(invoiceId)).unwrap();
      toast.success('Invoice approved successfully');
      dispatch(fetchInvoices({ ...filters, page: pagination.page, limit: pagination.limit }));
    } catch (err) {
      toast.error(err?.message || 'Failed to approve invoice');
    }
  };

  const handleFinalize = async (invoice) => {
    try {
      const invoiceId = resolveInvoiceId(invoice);
      if (!invoiceId) throw new Error('Invoice ID is missing for this record');

      await dispatch(finalizeInvoice(invoiceId)).unwrap();
      toast.success('Invoice finalized successfully');
      dispatch(fetchInvoices({ ...filters, page: pagination.page, limit: pagination.limit }));
    } catch (err) {
      toast.error(err?.message || 'Failed to finalize invoice');
    }
  };

  const handleVoid = async (invoice) => {
    try {
      const invoiceId = resolveInvoiceId(invoice);
      if (!invoiceId) throw new Error('Invoice ID is missing for this record');

      await dispatch(voidInvoice(invoiceId)).unwrap();
      toast.success('Invoice voided successfully');
      dispatch(fetchInvoices({ ...filters, page: pagination.page, limit: pagination.limit }));
    } catch (err) {
      toast.error(err?.message || 'Failed to void invoice');
    }
  };

  const getCustomerName = (customerId) => {
    const customer = customers.find((c) => c.id === customerId);
    return customer?.name || 'Unknown';
  };

  const getProjectName = (projectId) => {
    const project = projects.find((p) => p.id === projectId);
    return project?.name || 'Unknown';
  };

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
    columnHelper.accessor('customer_id', {
      header: 'Customer',
      cell: (info) => <span className="text-muted-foreground">{getCustomerName(info.getValue())}</span>,
    }),
    columnHelper.accessor('project_id', {
      header: 'Project',
      cell: (info) => <span className="text-muted-foreground">{getProjectName(info.getValue())}</span>,
    }),
    columnHelper.accessor('total_amount', {
      header: 'Amount',
      cell: (info) => (
        <CurrencyDisplay
          amount={info.getValue()}
          currency={info.row.original.currency}
        />
      ),
    }),
    columnHelper.accessor('outstanding_amount', {
      header: 'Outstanding',
      cell: (info) => (
        <CurrencyDisplay
          amount={info.getValue()}
          currency={info.row.original.currency}
        />
      ),
    }),
    columnHelper.accessor((row) => getInvoiceAgeDays(row), {
      id: 'aging',
      header: 'Aging',
      cell: (info) => renderAgingValue(info.getValue()),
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
          onSubmit={() => handleSubmit(props.row.original)}
          onApprove={() => handleApprove(props.row.original)}
          onFinalize={() => handleFinalize(props.row.original)}
          onVoid={() => handleVoid(props.row.original)}
        />
      ),
    }),
  ];

  const table = useReactTable({
    data: invoices,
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
      dispatch(fetchInvoices({ ...filters, page: newPage, limit: newLimit }));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Invoices</h1>
          <p className="text-muted-foreground">
            Manage and track all customer invoices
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
          <Button variant="outline" onClick={() => navigate('/invoices/create')}>
            <Plus className="h-4 w-4 mr-2" />
            Create Invoice
          </Button>
        </div>
      </header>

      {/* Filter Bar */}
      {showFilters && (
        <div className="rounded-lg border bg-card p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Status</label>
              <Select
                value={localFilters.status}
                onValueChange={(value) => handleFilterChange('status', value)}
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
              <label className="text-sm font-medium">Project</label>
              <EntitySearchSelect
                value={localFilters.project_id}
                onValueChange={(value) => handleFilterChange('project_id', value)}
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
                onValueChange={(value) => handleFilterChange('division', value)}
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
                onChange={(e) => handleFilterChange('team', e.target.value)}
              />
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
          <p className="font-medium">Error loading invoices</p>
          <p className="text-sm text-destructive/80">{getErrorMessage(error, 'Failed to load invoices')}</p>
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
              {Object.values(localFilters).some(v => v)
                ? 'Try adjusting your filters to see more results'
                : 'Create your first invoice to start tracking revenue'}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {Object.values(localFilters).some(v => v) ? (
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

    </section>
  );
}
