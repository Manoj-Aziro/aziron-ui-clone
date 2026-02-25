
import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Download, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { INVOICE_CURRENCY_OPTIONS } from '@/constants';

import { fetchAgingReport } from '@/redux/slices/reportSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { Skeleton } from '@/components/ui/skeleton';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';

export default function AgingReport() {
  const dispatch = useDispatch();
  const [viewMode, setViewMode] = useState('division');
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    division: '',
    customer_id: '',
    currency: '',
  });

  const { aging: reportData } = useSelector((state) => state.report);
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);

  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
  }, [dispatch]);

  useEffect(() => {
    fetchReportData();
  }, [viewMode, filters]);

  const fetchReportData = async () => {
    setLoading(true);
    try {
      const params = {
        view: viewMode,
        ...Object.fromEntries(
          Object.entries(filters).filter(([, v]) => v !== '')
        ),
      };
      await dispatch(fetchAgingReport(params)).unwrap();
    } catch (err) {
      toast.error(err?.message || 'Failed to fetch aging report');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters({ ...filters, [key]: value });
  };

  const handleClearFilters = () => {
    setFilters({
      division: '',
      customer_id: '',
      currency: '',
    });
  };

  const exportToExcel = () => {
    toast.info('Export feature coming soon');
    // TODO: Implement Excel export
  };

  // Get unique divisions from projects
  const divisions = [...new Set(projects.map((p) => p.division).filter(Boolean))];

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold">Debtors Aging Report</h1>
          <p className="text-muted-foreground mt-1">
            Analyze outstanding receivables by aging bracket
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={fetchReportData} variant="outline" size="sm">
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button onClick={exportToExcel} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export to Excel
          </Button>
        </div>
      </header>

      {/* Filters */}
      <div className="flex gap-4 items-end flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <label className="text-sm font-medium mb-2 block">Division</label>
          <Select
            value={filters.division}
            onValueChange={(value) => handleFilterChange('division', value)}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Divisions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Divisions</SelectItem>
              {divisions.map((division) => (
                <SelectItem key={division} value={division}>
                  {division}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="text-sm font-medium mb-2 block">Customer</label>
          <EntitySearchSelect
            value={filters.customer_id}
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

        <div className="flex-1 min-w-[200px]">
          <label className="text-sm font-medium mb-2 block">Currency</label>
          <Select
            value={filters.currency}
            onValueChange={(value) => handleFilterChange('currency', value)}
          >
            <SelectTrigger>
              <SelectValue placeholder="All Currencies" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Currencies</SelectItem>
              {INVOICE_CURRENCY_OPTIONS.map((currency) => (
                <SelectItem key={currency.value} value={currency.value}>
                  {currency.shortLabel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button onClick={handleClearFilters} variant="outline" size="sm">
          Clear Filters
        </Button>
      </div>

      {/* Report Views */}
      <Tabs value={viewMode} onValueChange={setViewMode}>
        <TabsList>
          <TabsTrigger value="division">By Division & Currency</TabsTrigger>
          <TabsTrigger value="customer">By Customer</TabsTrigger>
          <TabsTrigger value="project">By Project</TabsTrigger>
          <TabsTrigger value="detail">Invoice Detail</TabsTrigger>
        </TabsList>

        {/* View 1: By Division & Currency */}
        <TabsContent value="division">
          <DivisionCurrencyView data={reportData} loading={loading} />
        </TabsContent>

        {/* View 2: By Customer */}
        <TabsContent value="customer">
          <CustomerView data={reportData} loading={loading} customers={customers} />
        </TabsContent>

        {/* View 3: By Project */}
        <TabsContent value="project">
          <ProjectView data={reportData} loading={loading} projects={projects} />
        </TabsContent>

        {/* View 4: Invoice Detail */}
        <TabsContent value="detail">
          <InvoiceDetailView data={reportData} loading={loading} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

// View 1: By Division & Currency
function DivisionCurrencyView({ data, loading }) {
  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data || data.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-12 text-center">
        <p className="text-muted-foreground">No data available</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Division</TableHead>
            <TableHead>Currency</TableHead>
            <TableHead className="text-right">Total Outstanding</TableHead>
            <TableHead className="text-right text-red-600">&gt;30 days</TableHead>
            <TableHead className="text-right text-orange-600">16-30 days</TableHead>
            <TableHead className="text-right text-yellow-600">6-15 days</TableHead>
            <TableHead className="text-right text-blue-600">&lt;6 days</TableHead>
            <TableHead className="text-right text-green-600">Not Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, index) => (
            <TableRow key={index}>
              <TableCell className="font-medium">{row.division || '-'}</TableCell>
              <TableCell>{row.currency}</TableCell>
              <TableCell className="text-right font-semibold">
                <CurrencyDisplay amount={row.total_outstanding || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-red-600">
                <CurrencyDisplay amount={row.over_30_days || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-orange-600">
                <CurrencyDisplay amount={row.days_16_30 || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-yellow-600">
                <CurrencyDisplay amount={row.days_6_15 || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-blue-600">
                <CurrencyDisplay amount={row.under_6_days || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-green-600">
                <CurrencyDisplay amount={row.not_due || 0} currency={row.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// View 2: By Customer
function CustomerView({ data, loading, customers }) {
  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data || data.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-12 text-center">
        <p className="text-muted-foreground">No data available</p>
      </div>
    );
  }

  const getCustomerName = (customerId) => {
    const customer = customers.find((c) => c.id === customerId);
    return customer?.name || 'Unknown Customer';
  };

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead>Currency</TableHead>
            <TableHead className="text-right">Total Outstanding</TableHead>
            <TableHead className="text-right text-red-600">&gt;30 days</TableHead>
            <TableHead className="text-right text-orange-600">16-30 days</TableHead>
            <TableHead className="text-right text-yellow-600">6-15 days</TableHead>
            <TableHead className="text-right text-blue-600">&lt;6 days</TableHead>
            <TableHead className="text-right text-green-600">Not Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, index) => (
            <TableRow key={index}>
              <TableCell className="font-medium">
                {row.customer_name || getCustomerName(row.customer_id)}
              </TableCell>
              <TableCell>{row.currency}</TableCell>
              <TableCell className="text-right font-semibold">
                <CurrencyDisplay amount={row.total_outstanding || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-red-600">
                <CurrencyDisplay amount={row.over_30_days || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-orange-600">
                <CurrencyDisplay amount={row.days_16_30 || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-yellow-600">
                <CurrencyDisplay amount={row.days_6_15 || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-blue-600">
                <CurrencyDisplay amount={row.under_6_days || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-green-600">
                <CurrencyDisplay amount={row.not_due || 0} currency={row.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// View 3: By Project
function ProjectView({ data, loading, projects }) {
  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data || data.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-12 text-center">
        <p className="text-muted-foreground">No data available</p>
      </div>
    );
  }

  const getProjectName = (projectId) => {
    const project = projects.find((p) => p.id === projectId);
    return project?.name || 'Unknown Project';
  };

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Project</TableHead>
            <TableHead>Division</TableHead>
            <TableHead>Currency</TableHead>
            <TableHead className="text-right">Total Outstanding</TableHead>
            <TableHead className="text-right text-red-600">&gt;30 days</TableHead>
            <TableHead className="text-right text-orange-600">16-30 days</TableHead>
            <TableHead className="text-right text-yellow-600">6-15 days</TableHead>
            <TableHead className="text-right text-blue-600">&lt;6 days</TableHead>
            <TableHead className="text-right text-green-600">Not Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, index) => (
            <TableRow key={index}>
              <TableCell className="font-medium">
                {row.project_name || getProjectName(row.project_id)}
              </TableCell>
              <TableCell>{row.division || '-'}</TableCell>
              <TableCell>{row.currency}</TableCell>
              <TableCell className="text-right font-semibold">
                <CurrencyDisplay amount={row.total_outstanding || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-red-600">
                <CurrencyDisplay amount={row.over_30_days || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-orange-600">
                <CurrencyDisplay amount={row.days_16_30 || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-yellow-600">
                <CurrencyDisplay amount={row.days_6_15 || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-blue-600">
                <CurrencyDisplay amount={row.under_6_days || 0} currency={row.currency} />
              </TableCell>
              <TableCell className="text-right text-green-600">
                <CurrencyDisplay amount={row.not_due || 0} currency={row.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// View 4: Invoice Detail
function InvoiceDetailView({ data, loading }) {
  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!data || data.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-12 text-center">
        <p className="text-muted-foreground">No data available</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice Number</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Project</TableHead>
            <TableHead>Invoice Date</TableHead>
            <TableHead>Due Date</TableHead>
            <TableHead>Currency</TableHead>
            <TableHead className="text-right">Total Amount</TableHead>
            <TableHead className="text-right">Outstanding</TableHead>
            <TableHead className="text-right">Days Overdue</TableHead>
            <TableHead>Aging Bracket</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, index) => {
            const daysOverdue = row.days_overdue || 0;
            let agingBracket = 'Not Due';
            let bracketColor = 'text-green-600';
            
            if (daysOverdue > 30) {
              agingBracket = '>30 days';
              bracketColor = 'text-red-600';
            } else if (daysOverdue >= 16) {
              agingBracket = '16-30 days';
              bracketColor = 'text-orange-600';
            } else if (daysOverdue >= 6) {
              agingBracket = '6-15 days';
              bracketColor = 'text-yellow-600';
            } else if (daysOverdue > 0) {
              agingBracket = '<6 days';
              bracketColor = 'text-blue-600';
            }

            return (
              <TableRow key={index}>
                <TableCell className="font-medium">{row.invoice_number}</TableCell>
                <TableCell>{row.customer_name || '-'}</TableCell>
                <TableCell>{row.project_name || '-'}</TableCell>
                <TableCell>
                  <DateDisplay date={row.invoice_date} />
                </TableCell>
                <TableCell>
                  <DateDisplay date={row.due_date} />
                </TableCell>
                <TableCell>{row.currency}</TableCell>
                <TableCell className="text-right">
                  <CurrencyDisplay amount={row.total_amount || 0} currency={row.currency} />
                </TableCell>
                <TableCell className="text-right font-semibold">
                  <CurrencyDisplay amount={row.outstanding_amount || 0} currency={row.currency} />
                </TableCell>
                <TableCell className="text-right">
                  {daysOverdue > 0 ? (
                    <span className={daysOverdue > 30 ? 'text-red-600 font-medium' : 'text-orange-600'}>
                      {daysOverdue}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <span className={`font-medium ${bracketColor}`}>
                    {agingBracket}
                  </span>
                </TableCell>
                <TableCell>
                  <InvoiceStatusBadge status={row.status} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
