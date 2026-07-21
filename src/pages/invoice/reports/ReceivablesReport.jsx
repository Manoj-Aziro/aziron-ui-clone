import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronsUpDown, Search } from 'lucide-react';
import PropTypes from 'prop-types';

import { fetchReceivablesReport } from '@/redux/slices/reportSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchInvoices } from '@/redux/slices/invoiceSlice';
import { useCurrencyPreference } from '@/hooks/useCurrencyPreference';
import { BILLING_BOOK_OPTIONS } from '@/constants';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { CurrencySelector } from '@/components/invoice/CurrencySelector';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { resolveInvoiceId } from '@/pages/invoice/shared/invoiceIdentity';
import CsvExportButton from '@/components/ui/CSVExportButton';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';

const normalizeInvoiceNumber = (value) => String(value ?? '').trim();
const normalizeSearchText = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();
const resolveCustomerBillingBook = (customer) =>
  String(
    customer?.billing_book ??
      customer?.billingBook ??
      customer?.customer?.billing_book ??
      customer?.customer?.billingBook ??
      ''
  ).trim();
const getTodayDateValue = () => new Date().toISOString().slice(0, 10);
const createInitialFilters = () => ({
  customerIds: [],
  billingBooks: [],
  asOnDate: getTodayDateValue(),
});

const applyBillingBookFilter = (currentFilters, billingBooks, customerOptions) => {
  if (billingBooks.length === 0) {
    return { ...currentFilters, billingBooks };
  }

  const allowedBillingBooks = new Set(billingBooks);
  const nextCustomerIds = currentFilters.customerIds.filter((customerId) => {
    const customer = customerOptions.find((option) => option.value === customerId);
    return customer ? allowedBillingBooks.has(customer.billingBook) : false;
  });

  return {
    ...currentFilters,
    billingBooks,
    customerIds: nextCustomerIds,
  };
};

const buildReceivablesQueryParams = (currency, filters) => {
  const params = {
    currency,
    as_of_date: filters.asOnDate,
    customers: filters.customerIds,
    billing_books: filters.billingBooks,
  };

  return params;
};

const multiSelectOptionShape = PropTypes.shape({
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  label: PropTypes.string.isRequired,
  keywords: PropTypes.arrayOf(PropTypes.string),
});

function MultiSelectFilter({
  label,
  placeholder,
  options,
  selectedValues,
  onChange,
  emptyText = 'No options found',
  searchPlaceholder = 'Search...',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showImplicitAll, setShowImplicitAll] = useState(true);
  const optionValues = useMemo(() => options.map((option) => option.value), [options]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const displayAll = useMemo(() => {
    if (optionValues.length === 0) return false;
    const fullySelected = optionValues.every((value) => selectedSet.has(value));
    return (selectedValues.length === 0 && showImplicitAll) || fullySelected;
  }, [optionValues, selectedSet, selectedValues.length, showImplicitAll]);

  const selectedLabel = useMemo(() => {
    if (displayAll) return placeholder;
    if (selectedValues.length === 0) return `Select ${label}`;
    return options
      .filter((option) => selectedSet.has(option.value))
      .map((option) => option.label)
      .join(', ');
  }, [displayAll, placeholder, selectedValues.length, options, selectedSet, label]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) {
      return options;
    }

    return options.filter((option) => {
      const haystack = [option.label, option.value, ...(option.keywords || [])]
        .map(normalizeSearchText)
        .join(' ');

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  const toggleValue = (value) => {
    let nextValues;

    if (displayAll) {
      nextValues = optionValues.filter((item) => item !== value);
    } else if (selectedSet.has(value)) {
      nextValues = selectedValues.filter((item) => item !== value);
    } else {
      nextValues = [...selectedValues, value];
    }

    if (showImplicitAll) {
      setShowImplicitAll(false);
    }
    onChange(nextValues);
  };

  const handleSelectAllToggle = () => {
    if (optionValues.length === 0) return;

    if (displayAll) {
      setShowImplicitAll(false);
      onChange([]);
    } else {
      setShowImplicitAll(true);
      onChange([]);
    }
  };

  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">{label}</label>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-expanded={open}
            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span
              className={`truncate text-left ${
                displayAll || selectedValues.length > 0
                  ? 'text-foreground'
                  : 'text-muted-foreground'
              }`}
            >
              {selectedLabel}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
          <div className="border-b p-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 pl-8"
              />
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto p-2">
            {filteredOptions.length === 0 ? (
              <div className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
            ) : (
              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted">
                  <Checkbox
                    checked={displayAll}
                    onCheckedChange={handleSelectAllToggle}
                    aria-label="Select all options"
                  />
                  <span className="text-sm">Select All</span>
                </label>
                {filteredOptions.map((option) => (
                  <label
                    key={option.value}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted"
                  >
                    <Checkbox
                      checked={displayAll || selectedSet.has(option.value)}
                      onCheckedChange={() => toggleValue(option.value)}
                    />
                    <span className="text-sm">{option.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

MultiSelectFilter.propTypes = {
  label: PropTypes.string.isRequired,
  placeholder: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(multiSelectOptionShape).isRequired,
  selectedValues: PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.string, PropTypes.number]))
    .isRequired,
  onChange: PropTypes.func.isRequired,
  emptyText: PropTypes.string,
  searchPlaceholder: PropTypes.string,
};

const getRawReceivablesRows = (receivables) => {
  if (Array.isArray(receivables?.data)) {
    return receivables.data;
  }

  if (Array.isArray(receivables)) {
    return receivables;
  }

  return [];
};

const getReceivablesRows = (receivables, reportCurrency) => {
  const rawRows = getRawReceivablesRows(receivables);
  return rawRows.map((customer) => {
    const invoices = Array.isArray(customer?.invoices) ? customer.invoices : [];
    const oldestInvoiceDate = invoices.reduce((oldest, invoice) => {
      const invoiceDate = invoice?.invoice_date;
      if (!invoiceDate) {
        return oldest;
      }

      return !oldest || invoiceDate < oldest ? invoiceDate : oldest;
    }, '');
    const totalOutstanding = Number(
      customer?.total_outstanding_amount ??
        customer?.total_outstanding ??
        customer?.total_revenue ??
        0
    );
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

const formatAmountForCsv = (value) => {
  const numericValue = typeof value === 'number' ? value : Number(value);
  const safeValue = Number.isFinite(numericValue) ? numericValue : 0;
  return safeValue.toFixed(2);
};

const csvData = (receivablesRows) => {
  const rows = Array.isArray(receivablesRows) ? receivablesRows : [];

  return rows.map((row) => ({
    Customer: row.customer_name || 'N/A',
    'Invoice Count': row.total_invoices || 0,
    'Oldest Invoice': row.oldest_invoice_date || 'N/A',
    Outstanding: formatAmountForCsv(row.total_outstanding),
    Revenue: formatAmountForCsv(row.total_revenue),
  }));
};

export default function ReceivablesReport() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useTranslation('invoice-reports');
  const { receivables, loading } = useSelector((state) => state.report);
  const { allCustomers } = useSelector((state) => state.customer);
  const { invoices } = useSelector((state) => state.invoice);
  const [draftFilters, setDraftFilters] = useState(createInitialFilters);
  const [appliedFilters, setAppliedFilters] = useState(createInitialFilters);
  const [selectedCurrency, setSelectedCurrency] = useCurrencyPreference('USD');

  useEffect(() => {
    if (!allCustomers?.length) {
      dispatch(fetchAllCustomers());
    }
  }, [dispatch, allCustomers?.length]);

  useEffect(() => {
    dispatch(fetchInvoices({ page: 1, limit: 1000 }));
  }, [dispatch]);

  useEffect(() => {
    dispatch(fetchReceivablesReport(buildReceivablesQueryParams(selectedCurrency, appliedFilters)));
  }, [appliedFilters, dispatch, selectedCurrency]);

  const handleApplyFilter = () => {
    setAppliedFilters(draftFilters);
  };

  const handleClearFilter = () => {
    const nextFilters = createInitialFilters();
    setDraftFilters(nextFilters);
    setAppliedFilters(nextFilters);
  };

  const reportCurrency = useMemo(
    () => receivables?.currency || selectedCurrency,
    [receivables?.currency, selectedCurrency]
  );
  const receivablesData = useMemo(
    () => getReceivablesRows(receivables, reportCurrency),
    [receivables, reportCurrency]
  );
  const csvRows = useMemo(() => csvData(receivablesData), [receivablesData]);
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
    () =>
      allCustomers.map((customer) => ({
        value: customer.id,
        label: customer.name,
        billingBook: resolveCustomerBillingBook(customer),
      })),
    [allCustomers]
  );
  const filteredCustomerOptions = useMemo(() => {
    if (draftFilters.billingBooks.length === 0) {
      return customerOptions;
    }

    const allowedBillingBooks = new Set(draftFilters.billingBooks);
    return customerOptions.filter((customer) => allowedBillingBooks.has(customer.billingBook));
  }, [customerOptions, draftFilters.billingBooks]);
  const billingBookOptions = useMemo(() => {
    const customerBillingBooks = allCustomers
      .map((customer) => resolveCustomerBillingBook(customer))
      .filter(Boolean);
    const uniqueBillingBooks = Array.from(
      new Set([...BILLING_BOOK_OPTIONS.map((option) => option.value), ...customerBillingBooks])
    );

    return uniqueBillingBooks.map((billingBook) => ({
      value: billingBook,
      label: billingBook,
    }));
  }, [allCustomers]);
  const invoiceIdByNumber = useMemo(() => {
    const map = new Map();

    invoices.forEach((invoice) => {
      const invoiceId = resolveInvoiceId(invoice);
      [invoice?.invoice_number, invoice?.invoice_no].forEach((rawInvoiceNumber) => {
        const invoiceNumber = normalizeInvoiceNumber(rawInvoiceNumber);
        if (invoiceId && invoiceNumber) {
          map.set(invoiceNumber, invoiceId);
        }
      });
    });

    return map;
  }, [invoices]);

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
      <InvoicePageHeader
        title={t('receivables.title')}
        description={t('receivables.description', { currency: reportCurrency })}
        backHref="/invoice-reports"
        backLabel="Back to Reports"
        actions={
          <div className="flex items-center gap-2">
            <CurrencySelector value={selectedCurrency} onChange={setSelectedCurrency} />
            <CsvExportButton
              data={csvRows}
              filename={`receivables_${reportCurrency}.csv`}
              currency={reportCurrency}
            />
          </div>
        }
      />

      {/* Filter */}
      <div className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <MultiSelectFilter
            label={t('receivables.billingBook')}
            placeholder={t('receivables.allBillingBooks')}
            options={billingBookOptions}
            selectedValues={draftFilters.billingBooks}
            searchPlaceholder={t('receivables.searchBillingBooks')}
            onChange={(billingBooks) =>
              setDraftFilters((current) =>
                applyBillingBookFilter(current, billingBooks, customerOptions)
              )
            }
          />

          <MultiSelectFilter
            label={t('receivables.customer')}
            placeholder={t('receivables.allCustomers')}
            options={filteredCustomerOptions}
            selectedValues={draftFilters.customerIds}
            searchPlaceholder={t('receivables.searchCustomers')}
            onChange={(customerIds) => setDraftFilters((current) => ({ ...current, customerIds }))}
            emptyText={t('receivables.noCustomersFound')}
          />

          <div className="space-y-2">
            <label className="text-sm font-medium">{t('receivables.asOnDate')}</label>
            <Input
              type="date"
              value={draftFilters.asOnDate}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, asOnDate: event.target.value }))
              }
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={handleApplyFilter}>{t('common.applyFilter')}</Button>
          <Button variant="outline" onClick={handleClearFilter}>
            {t('common.clear')}
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-lg border bg-card p-5 xl:col-span-2">
          <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
            {t('receivables.totalRevenue', { currency: reportCurrency })}
          </p>
          <div className="mt-2 text-2xl font-bold sm:text-3xl">
            <CurrencyDisplay amount={totalRevenue} currency={reportCurrency} />
          </div>
        </div>

        <div className="rounded-lg border bg-card p-5 xl:col-span-2">
          <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
            {t('receivables.totalOutstanding', { currency: reportCurrency })}
          </p>
          <div className="mt-2 text-2xl font-bold sm:text-3xl">
            <CurrencyDisplay amount={totalOutstanding} currency={reportCurrency} />
          </div>
        </div>

        <div className="rounded-lg border bg-card p-5 xl:col-span-1">
          <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
            {t('receivables.totalCustomers')}
          </p>
          <p className="mt-2 text-2xl font-bold sm:text-3xl">{receivablesData.length}</p>
        </div>

        <div className="rounded-lg border bg-card p-5 xl:col-span-1">
          <p className="text-sm font-medium text-muted-foreground whitespace-nowrap">
            {t('receivables.totalInvoices')}
          </p>
          <p className="mt-2 text-2xl font-bold sm:text-3xl">{totalInvoices}</p>
        </div>
      </div>

      {/* Receivables Table */}
      {receivablesData.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyTitle>{t('receivables.emptyTitle')}</EmptyTitle>
            <EmptyDescription>
              {appliedFilters.customerIds.length > 0
                ? t('receivables.emptyDescriptionFiltered')
                : t('receivables.emptyDescription')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="overflow-x-auto">
            <div className="min-w-[900px] md:min-w-[1100px]">
              <div className="grid grid-cols-[minmax(0,2.2fr)_minmax(140px,0.8fr)_minmax(180px,1fr)_minmax(180px,1fr)_minmax(180px,1fr)] gap-4 border-b bg-muted/40 px-4 py-3 text-sm font-medium text-muted-foreground">
                <div>{t('receivables.customer')}</div>
                <div className="text-center">{t('receivables.invoiceCount')}</div>
                <div className="text-center">{t('receivables.oldestInvoice')}</div>
                <div className="text-right">{t('receivables.outstanding')}</div>
                <div className="text-right">{t('receivables.revenue')}</div>
              </div>

              <Accordion type="single" collapsible className="w-full">
                {receivablesData.map((customer, index) => (
                  <AccordionItem
                    key={customer.customer_id || `customer-${index}`}
                    value={customer.customer_id || `customer-${index}`}
                    className="border-b last:border-b-0"
                  >
                    <AccordionTrigger className="px-4 py-0 hover:no-underline">
                      <div className="grid flex-1 grid-cols-[minmax(0,2.2fr)_minmax(140px,0.8fr)_minmax(180px,1fr)_minmax(180px,1fr)_minmax(180px,1fr)] items-center gap-4 py-4 text-left text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {customer.customer_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t('receivables.expandToView')}
                          </p>
                        </div>
                        <div className="text-center">{customer.total_invoices}</div>
                        <div className="text-center">
                          {customer.oldest_invoice_date ? (
                            <DateDisplay date={customer.oldest_invoice_date} />
                          ) : (
                            '-'
                          )}
                        </div>
                        <div className="text-right">
                          <CurrencyDisplay
                            amount={customer.total_outstanding}
                            currency={customer.currency || reportCurrency}
                          />
                        </div>
                        <div className="text-right">
                          <CurrencyDisplay
                            amount={customer.total_revenue}
                            currency={customer.currency || reportCurrency}
                          />
                        </div>
                      </div>
                    </AccordionTrigger>

                    <AccordionContent className="px-4 pb-4">
                      <div className="rounded-md border bg-background">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t('receivables.invoiceNumber')}</TableHead>
                              <TableHead>{t('receivables.invoiceDate')}</TableHead>
                              <TableHead>{t('receivables.dueDate')}</TableHead>
                              <TableHead className="text-right">
                                {t('receivables.totalAmount')}
                              </TableHead>
                              <TableHead className="text-right">
                                {t('receivables.outstandingAmount')}
                              </TableHead>
                              <TableHead className="text-right">
                                {t('receivables.daysOverdue')}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {customer.invoices.length > 0 ? (
                              customer.invoices.map((invoice, invoiceIndex) => {
                                const invoiceNumber = normalizeInvoiceNumber(
                                  invoice?.invoice_no || invoice?.invoice_number
                                );
                                const invoiceId =
                                  resolveInvoiceId(invoice) || invoiceIdByNumber.get(invoiceNumber);

                                return (
                                  <TableRow
                                    key={`${customer.customer_id || index}-${invoiceId || invoice.invoice_no || invoiceIndex}`}
                                  >
                                    <TableCell className="font-medium">
                                      {invoiceId ? (
                                        <button
                                          type="button"
                                          onClick={() => navigate(`/invoices/${invoiceId}`)}
                                          className="font-medium text-az-primary hover:underline"
                                        >
                                          {invoice.invoice_no || invoiceId}
                                        </button>
                                      ) : (
                                        invoice.invoice_no || '-'
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      {invoice.invoice_date ? (
                                        <DateDisplay date={invoice.invoice_date} />
                                      ) : (
                                        '-'
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      {invoice.due_date ? (
                                        <DateDisplay date={invoice.due_date} />
                                      ) : (
                                        '-'
                                      )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <CurrencyDisplay
                                        amount={invoice.total_amount || 0}
                                        currency={
                                          invoice.currency || customer.currency || reportCurrency
                                        }
                                      />
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <CurrencyDisplay
                                        amount={invoice.outstanding_amount || 0}
                                        currency={
                                          invoice.currency || customer.currency || reportCurrency
                                        }
                                      />
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <span
                                        className={
                                          Number(invoice.days_overdue || 0) > 0
                                            ? 'font-medium text-red-600'
                                            : 'text-muted-foreground'
                                        }
                                      >
                                        {Number(invoice.days_overdue || 0)}
                                      </span>
                                    </TableCell>
                                  </TableRow>
                                );
                              })
                            ) : (
                              <TableRow>
                                <TableCell
                                  colSpan={6}
                                  className="py-8 text-center text-muted-foreground"
                                >
                                  {t('receivables.noInvoices')}
                                </TableCell>
                              </TableRow>
                            )}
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
      )}
    </section>
  );
}
