import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download } from 'lucide-react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import { fetchReceivablesReport } from '@/redux/slices/reportSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';

import { Button } from '@/components/ui/button';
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

const columnHelper = createColumnHelper();

export default function ReceivablesReport() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { receivables, loading } = useSelector((state) => state.report);
  const { customers } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [customerId, setCustomerId] = useState('');

  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchReceivablesReport());
  }, [dispatch]);

  const handleApplyFilter = () => {
    dispatch(fetchReceivablesReport(customerId ? { customer_id: customerId } : {}));
  };

  const handleClearFilter = () => {
    setCustomerId('');
    dispatch(fetchReceivablesReport());
  };

  const handleExport = () => {
    // TODO: Implement CSV export
    toast.info('Export feature coming soon');
  };

  const receivablesData = Array.isArray(receivables?.receivables)
    ? receivables.receivables
    : Array.isArray(receivables)
      ? receivables
      : [];
  const totalOutstanding = receivablesData.reduce((sum, r) => sum + r.total_outstanding, 0);
  const totalInvoices = receivablesData.reduce((sum, r) => sum + r.invoice_count, 0);

  const columns = [
    columnHelper.accessor('customer_name', {
      header: 'Customer',
      cell: (info) => <span className="font-medium">{info.getValue()}</span>,
    }),
    columnHelper.accessor('total_outstanding', {
      header: 'Total Outstanding',
      cell: (info) => (
        <CurrencyDisplay
          amount={info.getValue()}
          currency={info.row.original.currency || 'INR'}
        />
      ),
    }),
    columnHelper.accessor('oldest_invoice_date', {
      header: 'Oldest Invoice',
      cell: (info) => (
        info.getValue() ? <DateDisplay date={info.getValue()} /> : '-'
      ),
    }),
    columnHelper.accessor('invoice_count', {
      header: '# of Invoices',
      cell: (info) => (
        <span className="text-center w-full block">{info.getValue()}</span>
      ),
    }),
  ];

  const table = useReactTable({
    data: receivablesData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-96 w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/invoice-reports')}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Reports
          </Button>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-foreground">Outstanding Receivables</h1>
            <p className="text-muted-foreground mt-1">
              Outstanding amounts grouped by customer
            </p>
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </header>

      {/* Filter */}
      <div className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Filter by Customer</label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger>
                <SelectValue placeholder="All Customers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Customers</SelectItem>
                {customers.map((customer) => (
                  <SelectItem key={customer.id} value={customer.id}>
                    {customer.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 flex items-end gap-2">
            <Button onClick={handleApplyFilter}>Apply Filter</Button>
            <Button variant="outline" onClick={handleClearFilter}>
              Clear
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Outstanding</p>
          <p className="text-3xl font-bold mt-2">
            ₹{totalOutstanding.toLocaleString()}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Customers</p>
          <p className="text-3xl font-bold mt-2">
            {receivablesData.length}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Invoices</p>
          <p className="text-3xl font-bold mt-2">
            {totalInvoices}
          </p>
        </div>
      </div>

      {/* Receivables Table */}
      {receivablesData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>All invoices are fully paid!</EmptyTitle>
            <EmptyDescription>
              {customerId
                ? 'This customer has no outstanding invoices'
                : 'There are no outstanding receivables at this time'}
            </EmptyDescription>
          </EmptyHeader>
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
        </div>
      )}
    </section>
  );
}
