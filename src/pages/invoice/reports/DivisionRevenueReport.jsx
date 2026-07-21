import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

import { fetchInvoices } from '@/redux/slices/invoiceSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';
import { formatCurrency } from '@/services/invoiceApiService';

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
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { MonthSelect } from '@/components/invoice/MonthSelect';
import CsvExportButton from '@/components/ui/CSVExportButton';
import { useFilterState } from '@/hooks/useFilterState';
import { getCurrentMonthInputValue } from '@/lib/dateHelpers';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { compactQueryParams } from '@/pages/invoice/shared/queryParams';
import {
  aggregateDivisionRevenue,
  buildDivisionRevenueCsvData,
  formatDivisionRevenueContributionPercentage,
  isDivisionRevenueInvoiceIncluded,
  resolveDivisionRevenueMonthRange,
} from '@/pages/invoice/shared/divisionRevenue';
import { getInvoiceMonthValue } from '@/pages/invoice/shared/invoicePresentation';

const buildInitialFilters = () => ({
  start_month: getCurrentMonthInputValue(),
  end_month: getCurrentMonthInputValue(),
});

const buildInvoiceQuery = () =>
  compactQueryParams({
    page: 1,
    limit: 1000,
    sort: '-created_at',
  });

const resolveInvoiceMonthFilter = (invoiceMonth, availableInvoiceMonths, defaultInvoiceMonth) => {
  if (!invoiceMonth) {
    return defaultInvoiceMonth;
  }

  return availableInvoiceMonths.length > 0 && !availableInvoiceMonths.includes(invoiceMonth)
    ? defaultInvoiceMonth
    : invoiceMonth;
};

const resolveMonthRangeFilters = (filters, availableInvoiceMonths, defaultInvoiceMonth) => {
  const { startMonth, endMonth } = resolveDivisionRevenueMonthRange({
    start_month: resolveInvoiceMonthFilter(
      filters.start_month,
      availableInvoiceMonths,
      defaultInvoiceMonth
    ),
    end_month: resolveInvoiceMonthFilter(
      filters.end_month,
      availableInvoiceMonths,
      defaultInvoiceMonth
    ),
  });

  return {
    start_month: startMonth || defaultInvoiceMonth,
    end_month: endMonth || defaultInvoiceMonth,
  };
};

function RevenueValue({ amount, currency }) {
  if (currency) {
    return <CurrencyDisplay amount={amount} currency={currency} />;
  }

  return (
    <span className="font-medium">
      {amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
    </span>
  );
}

export default function DivisionRevenueReport() {
  const dispatch = useDispatch();
  const { t } = useTranslation('invoice-reports');
  const initialFilters = useMemo(() => buildInitialFilters(), []);
  const { filters, setFilter, replaceFilters } = useFilterState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const hasAutoAlignedInitialMonth = useRef(false);
  const { invoices, loading, error } = useSelector((state) => state.invoice);
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);

  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
    dispatch(fetchInvoices(buildInvoiceQuery()));
  }, [dispatch]);

  const availableInvoiceMonths = useMemo(
    () =>
      Array.from(
        new Set(invoices.map((invoice) => getInvoiceMonthValue(invoice)).filter(Boolean))
      ).sort((left, right) => right.localeCompare(left)),
    [invoices]
  );

  const defaultInvoiceMonth = availableInvoiceMonths[0] || getCurrentMonthInputValue();

  useEffect(() => {
    if (hasAutoAlignedInitialMonth.current || availableInvoiceMonths.length === 0) {
      return;
    }

    const shouldAutoAlign =
      filters.start_month === initialFilters.start_month &&
      filters.end_month === initialFilters.end_month &&
      appliedFilters.start_month === initialFilters.start_month &&
      appliedFilters.end_month === initialFilters.end_month;

    hasAutoAlignedInitialMonth.current = true;

    if (!shouldAutoAlign) {
      return;
    }

    const resolvedFilters = resolveMonthRangeFilters(
      initialFilters,
      availableInvoiceMonths,
      defaultInvoiceMonth
    );

    if (
      resolvedFilters.start_month === initialFilters.start_month &&
      resolvedFilters.end_month === initialFilters.end_month
    ) {
      return;
    }

    replaceFilters({ ...filters, ...resolvedFilters });
    startTransition(() => {
      setAppliedFilters((current) => ({ ...current, ...resolvedFilters }));
    });
  }, [
    appliedFilters.end_month,
    appliedFilters.start_month,
    availableInvoiceMonths,
    defaultInvoiceMonth,
    filters,
    initialFilters,
    initialFilters.end_month,
    initialFilters.start_month,
    replaceFilters,
  ]);

  const activeFilters = useMemo(
    () => ({
      ...appliedFilters,
      ...resolveMonthRangeFilters(appliedFilters, availableInvoiceMonths, defaultInvoiceMonth),
    }),
    [appliedFilters, availableInvoiceMonths, defaultInvoiceMonth]
  );

  const handleApplyFilters = () => {
    const nextAppliedFilters = {
      ...filters,
      ...resolveMonthRangeFilters(filters, availableInvoiceMonths, defaultInvoiceMonth),
    };
    setAppliedFilters(nextAppliedFilters);
  };

  const handleClearFilters = () => {
    const nextFilters = resolveMonthRangeFilters(
      initialFilters,
      availableInvoiceMonths,
      defaultInvoiceMonth
    );
    replaceFilters(nextFilters);
    setAppliedFilters(nextFilters);
  };

  const filteredInvoices = useMemo(
    () => invoices.filter((invoice) => isDivisionRevenueInvoiceIncluded(invoice, activeFilters)),
    [activeFilters, invoices]
  );

  const customerRows = useMemo(
    () =>
      aggregateDivisionRevenue({
        invoices,
        customers,
        projects,
        filters: activeFilters,
      }),
    [activeFilters, customers, invoices, projects]
  );

  const grandTotalRevenue = customerRows.reduce((sum, row) => sum + row.totalRevenue, 0);

  const reportCurrency = useMemo(() => {
    const currencies = Array.from(
      new Set(
        filteredInvoices.map((invoice) => String(invoice?.currency ?? '').trim()).filter(Boolean)
      )
    );
    return currencies.length === 1 ? currencies[0] : '';
  }, [filteredInvoices]);
  const csvData = useMemo(
    () =>
      buildDivisionRevenueCsvData({
        customerRows,
        grandTotalRevenue,
        formatRevenue: (amount) =>
          reportCurrency
            ? formatCurrency(amount, reportCurrency)
            : amount.toLocaleString(undefined, { maximumFractionDigits: 2 }),
      }),
    [customerRows, grandTotalRevenue, reportCurrency]
  );

  if (loading) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-[28rem] w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('divisionRevenue.title')}
        description={t('divisionRevenue.description')}
        backHref="/invoice-reports"
        backLabel={t('common.backToReports')}
        actions={
          <CsvExportButton
            data={csvData}
            filename="month_on_month_revenue_report.csv"
            currency={reportCurrency}
          />
        }
      />

      <InvoiceFilterCard
        actions={
          <>
            <Button onClick={handleApplyFilters}>{t('common.apply')}</Button>
            <Button variant="outline" onClick={handleClearFilters}>
              {t('common.clear')}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t('divisionRevenue.fromMonth')}</label>
            <MonthSelect
              value={filters.start_month}
              onChange={(value) => setFilter('start_month', value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('divisionRevenue.toMonth')}</label>
            <MonthSelect
              value={filters.end_month}
              onChange={(value) => setFilter('end_month', value)}
            />
          </div>
        </div>
      </InvoiceFilterCard>

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          <p className="font-medium">{t('divisionRevenue.errorTitle')}</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, 'Failed to load invoice data')}
          </p>
        </div>
      ) : null}

      {customerRows.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>{t('divisionRevenue.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('divisionRevenue.emptyDescription')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border bg-card">
            <div className="overflow-x-auto">
              <div className="min-w-[720px] md:min-w-[960px]">
                <div className="grid grid-cols-[minmax(0,2fr)_minmax(120px,0.8fr)_minmax(120px,0.8fr)_minmax(140px,0.9fr)_minmax(160px,1fr)] gap-4 border-b bg-muted/40 px-4 py-3 text-sm font-medium text-muted-foreground">
                  <div>{t('divisionRevenue.customer')}</div>
                  <div className="text-center">{t('divisionRevenue.projectCount')}</div>
                  <div className="text-center">{t('divisionRevenue.invoiceCount')}</div>
                  <div className="text-right">{t('divisionRevenue.contributionPercent')}</div>
                  <div className="text-right">{t('divisionRevenue.totalRevenue')}</div>
                </div>

                <Accordion type="single" collapsible className="w-full">
                  {customerRows.map((customer, index) => (
                    <AccordionItem
                      key={customer.customerId}
                      value={customer.customerId || `customer-${index}`}
                      className="border-b last:border-b-0"
                    >
                      <AccordionTrigger className="px-4 py-0 hover:no-underline">
                        <div className="grid flex-1 grid-cols-[minmax(0,2fr)_minmax(120px,0.8fr)_minmax(120px,0.8fr)_minmax(140px,0.9fr)_minmax(160px,1fr)] items-center gap-4 py-4 text-left text-sm">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {customer.customerName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {t('divisionRevenue.expandToViewProject')}
                            </p>
                          </div>
                          <div className="text-center">{customer.projectCount}</div>
                          <div className="text-center">{customer.invoiceCount}</div>
                          <div className="text-right text-muted-foreground">
                            {formatDivisionRevenueContributionPercentage(
                              customer.totalRevenue,
                              grandTotalRevenue
                            )}
                          </div>
                          <div className="text-right">
                            <RevenueValue
                              amount={customer.totalRevenue}
                              currency={reportCurrency}
                            />
                          </div>
                        </div>
                      </AccordionTrigger>

                      <AccordionContent className="px-4 pb-4">
                        <div className="rounded-md border bg-background overflow-x-auto">
                          <Table className="min-w-[560px]">
                            <TableHeader>
                              <TableRow>
                                <TableHead>{t('divisionRevenue.project')}</TableHead>
                                <TableHead className="text-center">
                                  {t('divisionRevenue.invoiceCount')}
                                </TableHead>
                                <TableHead className="text-right">
                                  {t('divisionRevenue.contributionPercent')}
                                </TableHead>
                                <TableHead className="text-right">
                                  {t('divisionRevenue.revenue')}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {customer.projects.map((project) => (
                                <TableRow key={`${customer.customerId}-${project.projectId}`}>
                                  <TableCell className="font-medium">
                                    {project.projectName}
                                  </TableCell>
                                  <TableCell className="text-center">
                                    {project.invoiceCount}
                                  </TableCell>
                                  <TableCell className="text-right text-muted-foreground">
                                    {formatDivisionRevenueContributionPercentage(
                                      project.revenue,
                                      customer.totalRevenue
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <RevenueValue
                                      amount={project.revenue}
                                      currency={reportCurrency}
                                    />
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-card p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  {t('divisionRevenue.grandTotalRevenue')}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t('divisionRevenue.grandTotalDescription')}
                </p>
              </div>
              <div className="text-right">
                <RevenueValue amount={grandTotalRevenue} currency={reportCurrency} />
                {!reportCurrency && filteredInvoices.length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('divisionRevenue.mixedCurrencies')}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
