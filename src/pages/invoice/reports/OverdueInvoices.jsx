import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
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
  fetchOverdueReport,
  setOverduePagination,
  setOverduePage,
} from '@/redux/slices/reportSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';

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
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { DataTablePagination } from '@/components/ui/pagination';

const columnHelper = createColumnHelper();

export default function OverdueInvoices() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { overdue, loading, overduePagination } = useSelector((state) => state.report);
  const { customers } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [filters, setFilters] = useState({
    customer_id: '',
    division: '',
    date_from: '',
    date_to: '',
    min_days: 0,
  });

  useEffect(() => {
    dispatch(fetchCustomers());
  }, [dispatch]);

  useEffect(() => {
    const params = {};
    if (filters.customer_id) params.customer_id = filters.customer_id;
    if (filters.division) params.division = filters.division;
    if (filters.date_from) params.date_from = filters.date_from;
    if (filters.date_to) params.date_to = filters.date_to;
    if (filters.min_days > 0) params.min_days = filters.min_days;
    params.page = overduePagination.page;
    params.limit = overduePagination.limit;
    dispatch(fetchOverdueReport(params));
    // Intentionally fetch on page/size changes only; filter fetch is user-triggered via Apply.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, overduePagination.page, overduePagination.limit]);

  const handleApplyFilters = () => {
    const params = {};
    if (filters.customer_id) params.customer_id = filters.customer_id;
    if (filters.division) params.division = filters.division;
    if (filters.date_from) params.date_from = filters.date_from;
    if (filters.date_to) params.date_to = filters.date_to;
    if (filters.min_days > 0) params.min_days = filters.min_days;
    params.page = 1;
    params.limit = overduePagination.limit;

    if (overduePagination.page === 1) {
      dispatch(fetchOverdueReport(params));
      return;
    }

    // Reset to first page on filter change; fetch is handled by pagination effect.
    dispatch(setOverduePage(1));
  };

  const handleClearFilters = () => {
    setFilters({ customer_id: '', division: '', date_from: '', date_to: '', min_days: 0 });

    if (overduePagination.page === 1) {
      dispatch(
        fetchOverdueReport({
          page: 1,
          limit: overduePagination.limit,
        })
      );
      return;
    }

    dispatch(setOverduePage(1));
  };

  const handleExport = () => {
    // TODO: Implement CSV export
    toast.info('Export feature coming soon');
  };

  const overdueInvoices = Array.isArray(overdue?.overdue_invoices)
    ? overdue.overdue_invoices
    : Array.isArray(overdue)
      ? overdue
      : [];
  const totalOverdueAmount = overdueInvoices.reduce((sum, inv) => sum + inv.outstanding, 0);
  const avgOverdueDays =
    overdueInvoices.length > 0
      ? Math.round(
          overdueInvoices.reduce((sum, inv) => sum + inv.overdue_days, 0) / overdueInvoices.length
        )
      : 0;

  const columns = [
    columnHelper.accessor('invoice_number', {
      header: 'Invoice #',
      cell: (info) => <span className="font-medium">{info.getValue()}</span>,
    }),
    columnHelper.accessor('customer_name', {
      header: 'Customer',
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor('invoice_date', {
      header: 'Invoice Date',
      cell: (info) => (info.getValue() ? <DateDisplay date={info.getValue()} /> : '-'),
    }),
    columnHelper.accessor('due_date', {
      header: 'Due Date',
      cell: (info) => (info.getValue() ? <DateDisplay date={info.getValue()} /> : '-'),
    }),
    columnHelper.accessor('total_amount', {
      header: 'Total Amount',
      cell: (info) => (
        <CurrencyDisplay amount={info.getValue()} currency={info.row.original.currency || 'INR'} />
      ),
    }),
    columnHelper.accessor('outstanding', {
      header: 'Outstanding',
      cell: (info) => (
        <span className="font-semibold text-red-600">
          <CurrencyDisplay
            amount={info.getValue()}
            currency={info.row.original.currency || 'INR'}
          />
        </span>
      ),
    }),
    columnHelper.accessor('overdue_days', {
      header: 'Days Overdue',
      cell: (info) => {
        const days = info.getValue();
        const colorClass =
          days > 90
            ? 'text-red-600 font-bold'
            : days > 60
              ? 'text-orange-600 font-semibold'
              : days > 30
                ? 'text-yellow-600 font-medium'
                : 'text-foreground';
        return <span className={colorClass}>{days}</span>;
      },
    }),
    columnHelper.accessor('sales_person', {
      header: 'Sales Person',
      cell: (info) => info.getValue() || '-',
    }),
  ];

  const table = useReactTable({
    data: overdueInvoices,
    columns,
    state: {
      sorting,
      pagination: {
        pageIndex: overduePagination.page - 1,
        pageSize: overduePagination.limit,
      },
    },
    pageCount: overduePagination.totalPages,
    manualPagination: true,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      const newPagination =
        typeof updater === 'function'
          ? updater({
              pageIndex: overduePagination.page - 1,
              pageSize: overduePagination.limit,
            })
          : updater;

      dispatch(
        setOverduePagination({
          page: newPagination.pageIndex + 1,
          limit: newPagination.pageSize,
        })
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/invoice-reports')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Reports
          </Button>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-foreground">Overdue Invoices</h1>
            <p className="text-muted-foreground mt-1">
              Track invoices past their due date and identify collection priorities
            </p>
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </header>

      {/* Filters */}
      <div className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Filter by Customer</label>
            <EntitySearchSelect
              value={filters.customer_id}
              onValueChange={(value) => setFilters({ ...filters, customer_id: value })}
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
            <label className="text-sm font-medium">Division</label>
            <Select
              value={filters.division}
              onValueChange={(value) => setFilters({ ...filters, division: value })}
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
            <label className="text-sm font-medium">Min Days Overdue</label>
            <Input
              type="number"
              min="0"
              placeholder="0"
              value={filters.min_days}
              onChange={(e) => setFilters({ ...filters, min_days: parseInt(e.target.value) || 0 })}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">From Date</label>
            <Input
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">To Date</label>
            <Input
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
            />
          </div>
        </div>

        <div className="flex gap-2 mt-4">
          <Button onClick={handleApplyFilters}>Apply Filters</Button>
          <Button variant="outline" onClick={handleClearFilters}>
            Clear
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Overdue Invoices</p>
          <p className="text-3xl font-bold mt-2">{overduePagination.total}</p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Overdue Amount</p>
          <p className="text-3xl font-bold mt-2">₹{totalOverdueAmount.toLocaleString()}</p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Average Days Overdue</p>
          <p className="text-3xl font-bold mt-2">{avgOverdueDays}</p>
        </div>
      </div>

      {/* Overdue Invoices Table */}
      {overdueInvoices.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>No overdue invoices!</EmptyTitle>
            <EmptyDescription>
              {filters.customer_id || filters.division || filters.min_days > 0
                ? 'No invoices match the selected filters'
                : 'All invoices are paid on time or not yet due'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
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
      )}
    </section>
  );
}
