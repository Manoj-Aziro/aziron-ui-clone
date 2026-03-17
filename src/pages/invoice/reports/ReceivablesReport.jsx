import { useEffect, useMemo, useState } from 'react';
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
import { useCurrencyPreference } from '@/hooks/useCurrencyPreference';

import { Button } from '@/components/ui/button';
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
import { CurrencySelector } from '@/components/invoice/CurrencySelector';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';

const columnHelper = createColumnHelper();

const getReceivablesRows = (receivables, reportCurrency) => {
  const rawRows = Array.isArray(receivables?.data)
    ? receivables.data
    : Array.isArray(receivables)
      ? receivables
      : [];

  return rawRows.map((customer) => {
    const invoices = Array.isArray(customer?.invoices) ? customer.invoices : [];
    const oldestInvoiceDate = invoices.reduce((oldest, invoice) => {
      const invoiceDate = invoice?.invoice_date;
      if (!invoiceDate) {
        return oldest;
      }

      return !oldest || invoiceDate < oldest ? invoiceDate : oldest;
    }, '');
    const totalOutstanding = Number(customer?.total_outstanding ?? customer?.total_revenue ?? 0);
    const totalRevenue = Number(customer?.total_revenue ?? 0);
    const currency = customer?.currency || invoices[0]?.currency || reportCurrency;

    return {
      ...customer,
      currency,
      invoices,
      oldest_invoice_date: customer?.oldest_invoice_date || oldestInvoiceDate,
      total_invoices: Number(customer?.total_invoices ?? invoices.length),
      total_revenue: totalRevenue,
      total_outstanding: totalOutstanding,
    };
  });
};

export default function ReceivablesReport() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { receivables, loading } = useSelector((state) => state.report);
  const { customers } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useCurrencyPreference('USD');

  useEffect(() => {
    dispatch(fetchCustomers());
  }, [dispatch]);

  useEffect(() => {
    dispatch(fetchReceivablesReport({ currency: selectedCurrency }));
  }, [dispatch, selectedCurrency]);

  const fetchReportData = (overrides = {}) => {
    const params = { currency: selectedCurrency, ...overrides };

    if (!params.customer_id) {
      delete params.customer_id;
    }

    dispatch(fetchReceivablesReport(params));
  };

  const handleApplyFilter = () => {
    fetchReportData(customerId ? { customer_id: customerId } : {});
  };

  const handleClearFilter = () => {
    setCustomerId('');
    fetchReportData();
  };

  const handleExport = () => {
    // TODO: Implement CSV export
    toast.info('Export feature coming soon');
  };

  const reportCurrency = useMemo(
    () => receivables?.currency || selectedCurrency,
    [receivables?.currency, selectedCurrency]
  );
  const receivablesData = useMemo(
    () => getReceivablesRows(receivables, reportCurrency),
    [receivables, reportCurrency]
  );
  const totalOutstanding = useMemo(
    () => receivablesData.reduce((sum, row) => sum + row.total_outstanding, 0),
    [receivablesData]
  );
  const totalInvoices = useMemo(
    () => receivablesData.reduce((sum, row) => sum + row.total_invoices, 0),
    [receivablesData]
  );
  const totalRevenue = useMemo(
    () => receivablesData.reduce((sum, row) => sum + row.total_revenue, 0),
    [receivablesData]
  );
  const customerOptions = useMemo(
    () => [
      { value: '', label: 'All Customers' },
      ...customers.map((customer) => ({
        value: customer.id,
        label: customer.name,
      })),
    ],
    [customers]
  );

  const columns = useMemo(
    () => [
      columnHelper.accessor('customer_name', {
        header: 'Customer',
        cell: (info) => <span className="font-medium">{info.getValue()}</span>,
      }),
      columnHelper.accessor('total_outstanding', {
        header: `Total Outstanding (${reportCurrency})`,
        cell: (info) => (
          <CurrencyDisplay
            amount={info.getValue()}
            currency={info.row.original.currency || reportCurrency}
          />
        ),
      }),
      columnHelper.accessor('oldest_invoice_date', {
        header: 'Oldest Invoice',
        cell: (info) => (info.getValue() ? <DateDisplay date={info.getValue()} /> : '-'),
      }),
      columnHelper.accessor('total_invoices', {
        header: '# of Invoices',
        cell: (info) => <span className="text-center w-full block">{info.getValue()}</span>,
      }),
    ],
    [reportCurrency]
  );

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
          <Button variant="ghost" size="sm" onClick={() => navigate('/invoice-reports')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Reports
          </Button>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-foreground">Outstanding Receivables</h1>
            <p className="text-muted-foreground mt-1">
              Outstanding amounts grouped by customer in {reportCurrency}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <CurrencySelector value={selectedCurrency} onChange={setSelectedCurrency} />
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
          </div>
        </div>
      </header>

      {/* Filter */}
      <div className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Filter by Customer</label>
            <EntitySearchSelect
              value={customerId}
              onValueChange={setCustomerId}
              placeholder="All Customers"
              searchPlaceholder="Search customer..."
              emptyText="No customers found"
              options={customerOptions}
            />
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
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Revenue ({reportCurrency})</p>
          <div className="mt-2 text-3xl font-bold">
            <CurrencyDisplay amount={totalRevenue} currency={reportCurrency} />
          </div>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Outstanding ({reportCurrency})</p>
          <div className="mt-2 text-3xl font-bold">
            <CurrencyDisplay amount={totalOutstanding} currency={reportCurrency} />
          </div>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Customers</p>
          <p className="text-3xl font-bold mt-2">{receivablesData.length}</p>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <p className="text-sm text-muted-foreground">Total Invoices</p>
          <p className="text-3xl font-bold mt-2">{totalInvoices}</p>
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
