import PropTypes from 'prop-types';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronsUpDown, Download } from 'lucide-react';
import { toast } from 'sonner';

import { BILLING_BOOK_OPTIONS } from '@/constants';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';
import { fetchTotalRevenueReport } from '@/redux/slices/reportSlice';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { MonthSelect } from '@/components/invoice/MonthSelect';
import { ReportMetricCards } from '@/components/invoice/reports/ReportMetricCards';
import { useCurrencyPreference } from '@/hooks/useCurrencyPreference';
import { useFilterState } from '@/hooks/useFilterState';
import { getCurrentMonthInputValue } from '@/lib/dateHelpers';
import { normalizeEntityId } from '@/pages/invoice/shared/invoiceIdentity';
import {
  getInvoiceCustomerName,
  getInvoiceMonthValue,
  getInvoiceProjectName,
  getInvoiceTotalAmount,
} from '@/pages/invoice/shared/invoicePresentation';

const MONTH_VALUE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const buildInitialFilters = () => ({
  billingBooks: [],
  customerIds: [],
  projectIds: [],
  start_month: getCurrentMonthInputValue(),
  end_month: getCurrentMonthInputValue(),
});

const toTrimmedText = (value) => String(value ?? '').trim();

const toFiniteNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeMonthValue = (value) => {
  const normalizedValue = toTrimmedText(value);
  return MONTH_VALUE_PATTERN.test(normalizedValue) ? normalizedValue : '';
};

const getRevenueAmount = (invoice) =>
  toFiniteNumber(invoice?.gross_revenue ?? invoice?.revenue ?? getInvoiceTotalAmount(invoice));

const resolveMonthRange = (startMonth = '', endMonth = '') => {
  const normalizedStartMonth = normalizeMonthValue(startMonth);
  const normalizedEndMonth = normalizeMonthValue(endMonth);

  if (
    normalizedStartMonth &&
    normalizedEndMonth &&
    normalizedStartMonth.localeCompare(normalizedEndMonth) > 0
  ) {
    return {
      start_month: normalizedEndMonth,
      end_month: normalizedStartMonth,
    };
  }

  return {
    start_month: normalizedStartMonth,
    end_month: normalizedEndMonth,
  };
};

const buildMonthRange = (startMonth, endMonth) => {
  if (!startMonth || !endMonth) {
    return [];
  }

  const months = [];
  const cursor = new Date(`${startMonth}-01T00:00:00`);
  const boundary = new Date(`${endMonth}-01T00:00:00`);

  while (cursor <= boundary) {
    const year = cursor.getFullYear();
    const month = String(cursor.getMonth() + 1).padStart(2, '0');
    months.push(`${year}-${month}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
};

const formatMonthLabel = (value) => {
  const normalizedValue = normalizeMonthValue(value);
  if (!normalizedValue) {
    return value || '-';
  }

  const [year, month] = normalizedValue.split('-');
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
};

const createMonthTotals = (months) => Object.fromEntries(months.map((month) => [month, 0]));

const resolveMonthRangeFilters = (nextFilters, defaultInvoiceMonth) => {
  const range = resolveMonthRange(nextFilters.start_month, nextFilters.end_month);

  return {
    ...nextFilters,
    start_month: range.start_month || defaultInvoiceMonth,
    end_month: range.end_month || defaultInvoiceMonth,
  };
};

const buildTotalRevenuePayload = (currency, filters, includeProjectFilter) => {
  const [fromYear = '', fromMonth = ''] = (filters.start_month || '').split('-');
  const [toYear = '', toMonth = ''] = (filters.end_month || '').split('-');
  const fromMonthIndex = Math.max(Number(fromMonth || 1) - 1, 0);
  const toMonthIndex = Math.max(Number(toMonth || 1) - 1, 0);

  return {
    currency: currency || 'USD',
    customers: Array.isArray(filters.customerIds) ? filters.customerIds : [],
    projects: includeProjectFilter && Array.isArray(filters.projectIds) ? filters.projectIds : [],
    billing_books: Array.isArray(filters.billingBooks) ? filters.billingBooks : [],
    from_month: MONTH_NAMES[fromMonthIndex] || '',
    from_year: fromYear ? Number(fromYear) : undefined,
    to_month: MONTH_NAMES[toMonthIndex] || '',
    to_year: toYear ? Number(toYear) : undefined,
  };
};

function RevenueValue({ amount, currency }) {
  if (currency) {
    return <CurrencyDisplay amount={amount} currency={currency} />;
  }

  return (
    <span className="font-medium">
      {amount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}
    </span>
  );
}

RevenueValue.propTypes = {
  amount: PropTypes.number.isRequired,
  currency: PropTypes.string,
};

RevenueValue.defaultProps = {
  currency: '',
};

function MultiSelectFilter({
  label,
  placeholder,
  options,
  selectedValues,
  onChange,
  emptyText = 'No options found',
}) {
  const [open, setOpen] = useState(false);

  const selectedLabel =
    selectedValues.length > 0
      ? options
          .filter((option) => selectedValues.includes(option.value))
          .map((option) => option.label)
          .join(', ')
      : placeholder;

  const toggleValue = (value) => {
    const nextValues = selectedValues.includes(value)
      ? selectedValues.filter((item) => item !== value)
      : [...selectedValues, value];
    onChange(nextValues);
  };

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">{label}</label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="truncate text-left text-muted-foreground">{selectedLabel}</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2">
          {options.length === 0 ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            <div className="space-y-2">
              {options.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted"
                >
                  <Checkbox
                    checked={selectedValues.includes(option.value)}
                    onCheckedChange={() => toggleValue(option.value)}
                  />
                  <span className="text-sm">{option.label}</span>
                </label>
              ))}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

MultiSelectFilter.propTypes = {
  label: PropTypes.string.isRequired,
  placeholder: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    })
  ).isRequired,
  selectedValues: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  emptyText: PropTypes.string,
};

MultiSelectFilter.defaultProps = {
  emptyText: 'No options found',
};

export function MonthlyRevenueMatrixReport({ mode, title, description }) {
  const dispatch = useDispatch();
  const initialFilters = useMemo(() => buildInitialFilters(), []);
  const { filters, setFilter, replaceFilters } = useFilterState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [selectedCurrency] = useCurrencyPreference('USD');

  const { customers, loading: customerLoading } = useSelector((state) => state.customer);
  const { projects, loading: projectLoading } = useSelector((state) => state.project);
  const {
    totalRevenue: totalRevenueReport,
    loading: reportLoading,
    error: reportError,
  } = useSelector((state) => state.report);

  const includeProjectFilter = mode === 'project';
  const defaultInvoiceMonth = getCurrentMonthInputValue();
  const activeFilters = useMemo(
    () => resolveMonthRangeFilters(appliedFilters, defaultInvoiceMonth),
    [appliedFilters, defaultInvoiceMonth]
  );
  const totalRevenuePayload = useMemo(
    () => buildTotalRevenuePayload(selectedCurrency, activeFilters, includeProjectFilter),
    [activeFilters, includeProjectFilter, selectedCurrency]
  );

  const getAllowedCustomerIdsForBillingBooks = (billingBooks, customerIds) => {
    if (billingBooks.length === 0) {
      return customerIds;
    }

    const allowedBillingBooks = new Set(billingBooks);
    const allowedCustomerIds = new Set(
      customers
        .filter((customer) => allowedBillingBooks.has(toTrimmedText(customer?.billing_book)))
        .map((customer) => normalizeEntityId(customer?.id))
        .filter(Boolean)
    );

    return customerIds.filter((customerId) => allowedCustomerIds.has(customerId));
  };

  const getAllowedProjectIds = (billingBooks, customerIds, projectIds) => {
    if (!includeProjectFilter) {
      return [];
    }

    const allowedBillingBooks = billingBooks.length > 0 ? new Set(billingBooks) : null;
    const allowedCustomerIds = customerIds.length > 0 ? new Set(customerIds) : null;
    const customerBillingBookById = new Map(
      customers.map((customer) => [
        normalizeEntityId(customer?.id),
        toTrimmedText(customer?.billing_book),
      ])
    );
    const allowedProjectIds = new Set(
      projects
        .filter((project) => {
          const customerId = normalizeEntityId(project?.customer_id);
          const customerBillingBook = customerBillingBookById.get(customerId);

          if (allowedBillingBooks && !allowedBillingBooks.has(customerBillingBook)) {
            return false;
          }

          if (allowedCustomerIds && !allowedCustomerIds.has(customerId)) {
            return false;
          }

          return true;
        })
        .map((project) => normalizeEntityId(project?.id))
        .filter(Boolean)
    );

    return projectIds.filter((projectId) => allowedProjectIds.has(projectId));
  };

  useEffect(() => {
    dispatch(fetchCustomers({ page: 1, limit: 1000 }));

    if (includeProjectFilter) {
      dispatch(fetchProjects({ page: 1, limit: 1000 }));
    }
  }, [dispatch, includeProjectFilter]);

  useEffect(() => {
    dispatch(fetchTotalRevenueReport(totalRevenuePayload));
  }, [dispatch, totalRevenuePayload]);

  const billingBookOptions = useMemo(() => {
    const customerBillingBooks = customers
      .map((customer) => toTrimmedText(customer?.billing_book))
      .filter(Boolean);

    return Array.from(
      new Set([...BILLING_BOOK_OPTIONS.map((option) => option.value), ...customerBillingBooks])
    ).map((billingBook) => ({
      value: billingBook,
      label: billingBook,
    }));
  }, [customers]);

  const customerOptions = useMemo(() => {
    const allowedBillingBooks =
      filters.billingBooks.length > 0 ? new Set(filters.billingBooks) : null;

    return customers
      .filter((customer) => {
        if (!allowedBillingBooks) {
          return true;
        }

        return allowedBillingBooks.has(toTrimmedText(customer?.billing_book));
      })
      .map((customer) => ({
        value: normalizeEntityId(customer?.id),
        label: toTrimmedText(customer?.name) || 'Unknown Customer',
      }))
      .filter((option) => option.value);
  }, [customers, filters.billingBooks]);

  const projectOptions = useMemo(() => {
    if (!includeProjectFilter) {
      return [];
    }

    const allowedBillingBooks =
      filters.billingBooks.length > 0 ? new Set(filters.billingBooks) : null;
    const allowedCustomerIds = filters.customerIds.length > 0 ? new Set(filters.customerIds) : null;
    const customerBillingBookById = new Map(
      customers.map((customer) => [
        normalizeEntityId(customer?.id),
        toTrimmedText(customer?.billing_book),
      ])
    );

    return projects
      .filter((project) => {
        const customerId = normalizeEntityId(project?.customer_id);
        const customerBillingBook = customerBillingBookById.get(customerId);

        if (allowedBillingBooks && !allowedBillingBooks.has(customerBillingBook)) {
          return false;
        }

        if (allowedCustomerIds && !allowedCustomerIds.has(customerId)) {
          return false;
        }

        return true;
      })
      .map((project) => ({
        value: normalizeEntityId(project?.id),
        label: toTrimmedText(project?.name) || 'Unknown Project',
      }))
      .filter((option) => option.value);
  }, [customers, filters.billingBooks, filters.customerIds, includeProjectFilter, projects]);

  const monthColumns = useMemo(
    () => buildMonthRange(activeFilters.start_month, activeFilters.end_month),
    [activeFilters.end_month, activeFilters.start_month]
  );

  const reportInvoices = useMemo(() => {
    if (Array.isArray(totalRevenueReport?.data)) {
      return totalRevenueReport.data;
    }

    return Array.isArray(totalRevenueReport) ? totalRevenueReport : [];
  }, [totalRevenueReport]);

  const rows = useMemo(() => {
    const buckets = new Map();
    const customerInfoById = new Map(
      customers.map((customer) => {
        const customerId = normalizeEntityId(customer?.id);
        return [
          customerId,
          {
            name: toTrimmedText(customer?.name),
            billingBook: toTrimmedText(customer?.billing_book),
          },
        ];
      })
    );
    const projectNameById = new Map(
      projects.map((project) => [normalizeEntityId(project?.id), toTrimmedText(project?.name)])
    );

    reportInvoices.forEach((invoice) => {
      const customerId = normalizeEntityId(invoice?.customer_id) || '__unknown_customer__';
      const projectId = normalizeEntityId(invoice?.project_id) || '__unknown_project__';
      const customerInfo = customerInfoById.get(customerId);
      const projectNameFromMap = projectNameById.get(projectId);
      const customerName =
        customerInfo?.name || getInvoiceCustomerName(invoice, customers, 'Unknown Customer');
      const projectName =
        projectNameFromMap || getInvoiceProjectName(invoice, projects, 'Unknown Project');
      const billingBook = customerInfo?.billingBook || '-';
      const invoiceMonth = getInvoiceMonthValue(invoice);
      const revenue = getRevenueAmount(invoice);
      const bucketKey =
        mode === 'customer' ? customerId : `${customerId}::${projectId || '__unknown_project__'}`;

      if (!buckets.has(bucketKey)) {
        buckets.set(bucketKey, {
          id: bucketKey,
          customerId,
          customerName,
          billingBook,
          projectId,
          projectName,
          invoiceCount: 0,
          totalRevenue: 0,
          monthTotals: createMonthTotals(monthColumns),
        });
      }

      const bucket = buckets.get(bucketKey);
      bucket.invoiceCount += 1;
      bucket.totalRevenue += revenue;
      if (invoiceMonth in bucket.monthTotals) {
        bucket.monthTotals[invoiceMonth] += revenue;
      }
    });

    return Array.from(buckets.values()).sort((left, right) => {
      if (right.totalRevenue !== left.totalRevenue) {
        return right.totalRevenue - left.totalRevenue;
      }

      if (left.customerName !== right.customerName) {
        return left.customerName.localeCompare(right.customerName);
      }

      return left.projectName.localeCompare(right.projectName);
    });
  }, [customers, mode, monthColumns, projects, reportInvoices]);

  const totalRevenue = rows.reduce((sum, row) => sum + row.totalRevenue, 0);

  const reportCurrency = useMemo(() => {
    const currencies = Array.from(
      new Set(reportInvoices.map((invoice) => toTrimmedText(invoice?.currency)).filter(Boolean))
    );

    if (currencies.length === 1) {
      return currencies[0];
    }

    return selectedCurrency || '';
  }, [reportInvoices, selectedCurrency]);

  const loading = reportLoading || customerLoading || (includeProjectFilter && projectLoading);

  const handleApplyFilters = () => {
    setAppliedFilters(resolveMonthRangeFilters(filters, defaultInvoiceMonth));
  };

  const handleClearFilters = () => {
    const nextFilters = resolveMonthRangeFilters(
      {
        ...initialFilters,
        projectIds: includeProjectFilter ? [] : initialFilters.projectIds,
      },
      defaultInvoiceMonth
    );
    replaceFilters(nextFilters);
    setAppliedFilters(nextFilters);
  };

  const handleExport = () => {
    toast.info('Export feature coming soon');
  };

  useEffect(() => {
    if (!includeProjectFilter && filters.projectIds.length > 0) {
      setFilter('projectIds', []);
    }
  }, [filters.projectIds.length, includeProjectFilter, setFilter]);

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-[28rem] w-full" />
      </section>
    );
  }

  const entityColumnLabel = includeProjectFilter ? 'Project' : 'Customer';
  const emptyDescription = includeProjectFilter
    ? 'No project revenue was found for the selected filters.'
    : 'No customer revenue was found for the selected filters.';

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={title}
        description={description}
        backHref="/invoice-reports"
        backLabel="Back to Reports"
        actions={
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        }
      />

      <InvoiceFilterCard
        actions={
          <>
            <Button onClick={handleApplyFilters}>Apply</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              Clear
            </Button>
          </>
        }
      >
        <div
          className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
            includeProjectFilter ? 'xl:grid-cols-5' : 'xl:grid-cols-4'
          }`}
        >
          <MultiSelectFilter
            label="Billing Book"
            placeholder="Select billing books"
            options={billingBookOptions}
            selectedValues={filters.billingBooks}
            onChange={(value) => {
              const nextCustomerIds = getAllowedCustomerIdsForBillingBooks(
                value,
                filters.customerIds
              );
              const nextProjectIds = getAllowedProjectIds(
                value,
                nextCustomerIds,
                filters.projectIds
              );
              setFilter('billingBooks', value);
              setFilter('customerIds', nextCustomerIds);
              if (includeProjectFilter) {
                setFilter('projectIds', nextProjectIds);
              }
            }}
          />

          <MultiSelectFilter
            label="Customer"
            placeholder="Select customers"
            options={customerOptions}
            selectedValues={filters.customerIds}
            onChange={(value) => {
              const nextProjectIds = getAllowedProjectIds(
                filters.billingBooks,
                value,
                filters.projectIds
              );
              setFilter('customerIds', value);
              if (includeProjectFilter) {
                setFilter('projectIds', nextProjectIds);
              }
            }}
            emptyText="No customers found"
          />

          {includeProjectFilter ? (
            <MultiSelectFilter
              label="Project"
              placeholder="Select projects"
              options={projectOptions}
              selectedValues={filters.projectIds}
              onChange={(value) => setFilter('projectIds', value)}
              emptyText="No projects found"
            />
          ) : null}

          <div className="space-y-2">
            <label className="text-sm font-medium">From Month</label>
            <MonthSelect
              value={filters.start_month}
              onChange={(value) => setFilter('start_month', value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">To Month</label>
            <MonthSelect
              value={filters.end_month}
              onChange={(value) => setFilter('end_month', value)}
            />
          </div>
        </div>
      </InvoiceFilterCard>

      <div className="rounded-lg border border-dashed border-border/70 bg-card/60 p-4">
        <p className="text-sm font-medium text-foreground">Live report endpoint</p>
        <p className="text-sm text-muted-foreground">
          Results now load from `/api/v1/ar/reports/total_revenue` using the selected filters.
        </p>
      </div>

      {reportError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          Failed to load total revenue report data.
        </div>
      ) : null}

      <ReportMetricCards
        items={[
          {
            label: 'Total Revenue',
            value: <RevenueValue amount={totalRevenue} currency={reportCurrency} />,
            helperText: reportCurrency ? `All amounts in ${reportCurrency}` : 'Mixed currencies',
          },
          {
            label: includeProjectFilter ? 'Projects Shown' : 'Customers Shown',
            value: rows.length,
            helperText: `${reportInvoices.length} invoice(s) included`,
          },
          {
            label: 'Month Range',
            value:
              monthColumns.length > 0
                ? `${formatMonthLabel(monthColumns[0])} - ${formatMonthLabel(
                    monthColumns[monthColumns.length - 1]
                  )}`
                : '-',
          },
        ]}
      />

      {rows.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>No revenue data</EmptyTitle>
            <EmptyDescription>{emptyDescription}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Billing Book</TableHead>
                  {includeProjectFilter ? <TableHead>{entityColumnLabel}</TableHead> : null}
                  {monthColumns.map((month) => (
                    <TableHead key={month} className="whitespace-nowrap text-right">
                      {formatMonthLabel(month)}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Total Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.customerName}</TableCell>
                    <TableCell>{row.billingBook || '-'}</TableCell>
                    {includeProjectFilter ? (
                      <TableCell className="font-medium">{row.projectName}</TableCell>
                    ) : null}
                    {monthColumns.map((month) => (
                      <TableCell key={`${row.id}-${month}`} className="text-right">
                        <RevenueValue
                          amount={row.monthTotals[month] || 0}
                          currency={reportCurrency}
                        />
                      </TableCell>
                    ))}
                    <TableCell className="text-right">
                      <RevenueValue amount={row.totalRevenue} currency={reportCurrency} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </section>
  );
}

MonthlyRevenueMatrixReport.propTypes = {
  mode: PropTypes.oneOf(['customer', 'project']).isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
};
