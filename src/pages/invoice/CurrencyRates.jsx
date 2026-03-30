import { useState, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Plus, Edit, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuthUser, isArAdmin } from '@/hooks/use-auth';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { CURRENCY_RATE_OPTIONS } from '@/constants';
import { parseDecimalInput, parseDecimalInputOrZero } from '@/lib/decimalInput';

import {
  fetchCurrencyRates,
  createCurrencyRate,
  updateCurrencyRate,
} from '@/redux/slices/currencySlice';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { MonthSelect } from '@/components/invoice/MonthSelect';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
} from '@/components/ui/empty';
import { getErrorMessage } from '@/lib/getErrorMessage';
import CsvExportButton from '@/components/ui/CSVExportButton';

const RATE_INPUT_OPTIONS = { maxFractionDigits: 4 };

const MONTHS = [
  { label: 'Jan', value: '01' },
  { label: 'Feb', value: '02' },
  { label: 'Mar', value: '03' },
  { label: 'Apr', value: '04' },
  { label: 'May', value: '05' },
  { label: 'Jun', value: '06' },
  { label: 'Jul', value: '07' },
  { label: 'Aug', value: '08' },
  { label: 'Sep', value: '09' },
  { label: 'Oct', value: '10' },
  { label: 'Nov', value: '11' },
  { label: 'Dec', value: '12' },
];

const toMonthInputValue = (monthValue) => {
  if (!monthValue) return '';
  if (/^\d{4}-\d{2}$/.test(monthValue)) return monthValue;

  const parsed = new Date(monthValue);
  if (Number.isNaN(parsed.getTime())) return '';

  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

const toMonthPayloadValue = (monthValue) => {
  if (!monthValue) return '';
  return `${monthValue}-01T00:00:00Z`;
};

const parseMonthParts = (value) => {
  if (!value) {
    return { year: '', month: '' };
  }

  const match = value.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) {
    return { year: '', month: '' };
  }

  return { year: match[1], month: match[2] };
};

export default function CurrencyRates() {
  const { t } = useTranslation(['invoice-currency-rates', 'invoice-common']);
  const dispatch = useDispatch();
  const { rates, loading, error } = useSelector((state) => state.currency);
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedRate, setSelectedRate] = useState(null);
  const [monthSelection, setMonthSelection] = useState({ month: '', year: '' });
  const [activeYear, setActiveYear] = useState(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState('');
  const [calendarInitialized, setCalendarInitialized] = useState(false);
  const detailPanelRef = useRef(null);

  const form = useForm({
    defaultValues: {
      month: '',
      currency_code: 'INR',
      conversion_rate: '',
    },
  });

  useEffect(() => {
    dispatch(fetchCurrencyRates());
  }, [dispatch]);

  // Initialize the calendar selection when rates first load so the latest month is highlighted by default.
  useEffect(() => {
    if (calendarInitialized || !rates?.length) {
      return;
    }

    const sortedMonths = rates
      .map((rate) => toMonthInputValue(rate.month))
      .filter(Boolean)
      .sort();

    const latestMonth = sortedMonths[sortedMonths.length - 1];

    if (latestMonth) {
      const [year] = latestMonth.split('-');
      setActiveYear(Number(year));
      setSelectedMonth(latestMonth);
    } else {
      const fallbackMonth = `${new Date().getFullYear()}-${String(
        new Date().getMonth() + 1
      ).padStart(2, '0')}`;
      setSelectedMonth(fallbackMonth);
    }

    setCalendarInitialized(true);
  }, [rates, calendarInitialized]);

  // Keep the selected month aligned with the currently active year when users navigate the calendar.
  useEffect(() => {
    if (!selectedMonth) {
      return;
    }

    const [yearPart, monthPart = '01'] = selectedMonth.split('-');
    if (Number(yearPart) === activeYear) {
      return;
    }

    setSelectedMonth(`${activeYear}-${monthPart}`);
  }, [activeYear, selectedMonth]);

  const formatMonth = (month) => {
    if (!month) return 'Unknown';
    const normalized = toMonthInputValue(month);
    if (!normalized) return 'Unknown';
    const [year, monthNum] = normalized.split('-');
    const date = new Date(Number(year), Number(monthNum) - 1);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  };

  const csvData = useMemo(() => {
    return (rates || []).map((rate) => ({
      Month: formatMonth(rate.month),
      Currency: rate.currency_code || rate.currency || '-',
      'Exchange Rate (per 1 USD)': parseDecimalInputOrZero(
        rate.conversion_rate ?? rate.rate ?? 0,
        RATE_INPUT_OPTIONS
      ).toFixed(2),
      'Created At': rate.created_at
        ? new Date(rate.created_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '-',
      'Last Updated': rate.updated_at
        ? new Date(rate.updated_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '-',
      'Updated By': rate.updated_by || 'System',
    }));
  }, [rates]);

  const ratesByYearAndMonth = useMemo(() => {
    return (rates || []).reduce((acc, rate) => {
      const normalized = toMonthInputValue(rate.month);
      if (!normalized) {
        return acc;
      }

      const [year, month] = normalized.split('-');
      if (!acc[year]) {
        acc[year] = {};
      }
      if (!acc[year][month]) {
        acc[year][month] = [];
      }
      acc[year][month].push(rate);
      return acc;
    }, {});
  }, [rates]);

  const selectedMonthRates = useMemo(() => {
    if (!selectedMonth) {
      return [];
    }
    const [year, month] = selectedMonth.split('-');
    return ratesByYearAndMonth[String(year)]?.[month] || [];
  }, [selectedMonth, ratesByYearAndMonth]);

  const currentYearRates = ratesByYearAndMonth[String(activeYear)] || {};
  const totalRatesForYear = Object.values(currentYearRates).reduce(
    (sum, entries) => sum + entries.length,
    0
  );
  const selectedMonthDisplay = formatMonth(selectedMonth);

  const showManageRatesUnauthorizedMessage = () => {
    toast.error(t('messages.unauthorized'));
  };

  const handleCreate = (preselectedMonth) => {
    if (!userIsArAdmin) {
      showManageRatesUnauthorizedMessage();
      return;
    }

    const normalizedMonth = toMonthInputValue(preselectedMonth);

    setIsEditMode(false);
    setSelectedRate(null);
    form.reset({
      month: normalizedMonth || '',
      currency_code: 'INR',
      conversion_rate: '',
    });
    setMonthSelection(parseMonthParts(normalizedMonth));
    setIsDialogOpen(true);
  };

  const handleEdit = (rate) => {
    if (!userIsArAdmin) {
      showManageRatesUnauthorizedMessage();
      return;
    }

    setIsEditMode(true);
    setSelectedRate(rate);
    form.reset({
      month: toMonthInputValue(rate.month),
      currency_code: rate.currency_code || rate.currency || 'INR',
      conversion_rate: String(rate.conversion_rate ?? rate.rate ?? ''),
    });
    setMonthSelection(parseMonthParts(toMonthInputValue(rate.month)));
    setIsDialogOpen(true);
  };

  const onSubmit = async (data) => {
    if (!userIsArAdmin) {
      showManageRatesUnauthorizedMessage();
      return;
    }

    try {
      const payload = {
        month: toMonthPayloadValue(data.month),
        currency_code: data.currency_code,
        conversion_rate: parseDecimalInput(data.conversion_rate, RATE_INPUT_OPTIONS),
      };

      if (isEditMode) {
        if (!selectedRate?.id) {
          toast.error(t('messages.saveError'));
          return;
        }
        await dispatch(updateCurrencyRate({ id: selectedRate.id, data: payload })).unwrap();
        dispatch(fetchCurrencyRates());
        toast.success(t('messages.updateSuccess'));
      } else {
        await dispatch(createCurrencyRate(payload)).unwrap();
        dispatch(fetchCurrencyRates());
        toast.success(t('messages.createSuccess'));
      }
      setIsDialogOpen(false);
      form.reset();
      setMonthSelection({ month: '', year: '' });
    } catch (err) {
      toast.error(getErrorMessage(err, t('messages.saveError')));
    }
  };

  const goToPreviousYear = () => setActiveYear((prev) => prev - 1);
  const goToNextYear = () => setActiveYear((prev) => prev + 1);
  const handleMonthCardClick = (monthValue) => {
    setSelectedMonth(`${activeYear}-${monthValue}`);

    if (typeof window === 'undefined') {
      return;
    }

    const prefersStackedLayout = window.innerWidth < 1024; // below lg breakpoint
    if (prefersStackedLayout && detailPanelRef.current) {
      detailPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">{t('page.title')}</h1>
          <p className="text-muted-foreground">{t('page.subtitle')}</p>
        </div>
        <div className="flex gap-2 items-center">
          {userIsArAdmin && (
            <Button variant="outline" onClick={handleCreate}>
              <Plus className="h-4 w-4 mr-2" />
              {t('page.addRate')}
            </Button>
          )}
          <CsvExportButton data={csvData} filename="currency_rates.csv" />
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
          <p className="font-medium">{t('messages.loadError')}</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, t('messages.saveError'))}
          </p>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : rates.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>{t('empty.title')}</EmptyTitle>
            <EmptyDescription>{t('empty.description')}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {userIsArAdmin ? (
              <Button onClick={() => handleCreate()}>{t('empty.addRate')}</Button>
            ) : (
              <p className="text-sm text-muted-foreground">{t('empty.readOnly')}</p>
            )}
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-4 xl:gap-6 lg:grid-cols-[minmax(320px,_40%),_minmax(0,_60%)] xl:grid-cols-[minmax(380px,_40%),_minmax(0,_60%)]">
          <div className="rounded-2xl border border-border bg-[radial-gradient(circle_at_top,_hsl(var(--muted)),_hsl(var(--background)))] p-5 text-foreground shadow">
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-foreground hover:bg-muted"
                onClick={goToPreviousYear}
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <div className="text-center">
                <p className="text-xs uppercase tracking-[0.4em] text-muted-foreground">
                  {t('calendar.yearLabel', { defaultValue: 'Year' })}
                </p>
                <p className="text-3xl font-semibold leading-tight">{activeYear}</p>
                <p className="text-xs text-muted-foreground">
                  {t('calendar.totalRates', {
                    defaultValue: `${totalRatesForYear} rate${totalRatesForYear === 1 ? '' : 's'} tracked`,
                    count: totalRatesForYear,
                  })}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-foreground hover:bg-muted"
                onClick={goToNextYear}
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {MONTHS.map((month) => {
                const monthKey = `${activeYear}-${month.value}`;
                const monthRates = currentYearRates[month.value] || [];
                const isActive = selectedMonth === monthKey;
                const hasRates = monthRates.length > 0;
                const displayRates = monthRates.slice(0, 2);
                const remainingCount = monthRates.length - displayRates.length;

                const baseClasses =
                  'flex min-h-[100px] flex-col justify-between rounded-2xl border px-3 py-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background';
                const stateClasses = isActive
                  ? 'border-primary bg-primary/10 text-primary shadow-lg'
                  : hasRates
                    ? 'border-border bg-card/80 text-foreground hover:border-primary'
                    : 'border-dashed border-border text-muted-foreground hover:border-border';

                return (
                  <button
                    key={month.value}
                    type="button"
                    className={`${baseClasses} ${stateClasses}`}
                    onClick={() => handleMonthCardClick(month.value)}
                    aria-pressed={isActive}
                  >
                    <div className="text-lg font-semibold leading-tight">{month.label}</div>
                    {hasRates ? (
                      <div className="mt-1 flex min-h-[40px] flex-col gap-0.5 text-xs font-medium text-muted-foreground">
                        {displayRates.map((rate, index) => {
                          const currency = rate.currency_code || rate.currency || '-';
                          const value = parseDecimalInputOrZero(
                            rate.conversion_rate ?? rate.rate ?? 0,
                            RATE_INPUT_OPTIONS
                          ).toFixed(2);
                          return (
                            <p key={`${currency}-${month.value}-${index}`}>
                              {value} {currency}
                            </p>
                          );
                        })}
                        {remainingCount > 0 && <p>+{remainingCount} more</p>}
                      </div>
                    ) : (
                      <p className="mt-1 min-h-[40px] text-xs font-normal text-muted-foreground">
                        {t('calendar.emptyState', { defaultValue: 'No rate yet' })}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div ref={detailPanelRef} className="rounded-2xl border bg-card/80 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {t('calendar.selectedMonthLabel', { defaultValue: 'Selected month' })}
                </p>
                <h3 className="text-2xl font-semibold text-foreground">{selectedMonthDisplay}</h3>
              </div>
              {userIsArAdmin && (
                <Button variant="outline" size="sm" onClick={() => handleCreate(selectedMonth)}>
                  <Plus className="mr-2 h-4 w-4" />
                  {t('page.addRate')}
                </Button>
              )}
            </div>

            <div className="mt-5 space-y-3">
              {selectedMonthRates.length > 0 ? (
                selectedMonthRates.map((rate, index) => {
                  const currency = rate.currency_code || rate.currency || '-';
                  const value = parseDecimalInputOrZero(
                    rate.conversion_rate ?? rate.rate ?? 0,
                    RATE_INPUT_OPTIONS
                  ).toFixed(2);
                  const updatedAt = rate.updated_at
                    ? new Date(rate.updated_at).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })
                    : '-';

                  return (
                    <div
                      key={`${currency}-${selectedMonth}-${rate.id ?? index}`}
                      className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3 shadow-sm"
                    >
                      <div className="w-full space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-base font-semibold text-foreground">{currency}</p>
                        </div>
                        <p className="text-xs text-muted-foreground/80">
                          {t('table.lastUpdated')}: {updatedAt} · {t('table.updatedBy')}{' '}
                          {rate.updated_by || t('table.system')}
                        </p>
                      </div>
                      <div className="flex-none w-fit ml-8 text-right">
                        <p className="text-sm font-semibold text-muted-foreground text-right">
                          {value} {currency}
                        </p>
                      </div>
                      {userIsArAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="ml-3 flex-shrink-0"
                          onClick={() => handleEdit(rate)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-border/70 bg-muted/40 p-5 text-sm text-muted-foreground">
                  {t('calendar.noRatesForMonth', {
                    defaultValue: 'No rates recorded for this month yet.',
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen && !userIsArAdmin) {
            showManageRatesUnauthorizedMessage();
            return;
          }
          setIsDialogOpen(nextOpen);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEditMode ? t('dialog.titleEdit') : t('dialog.titleAdd')}</DialogTitle>
            <DialogDescription>
              {t('dialog.description')}{' '}
              <span className="font-medium text-foreground">{t('dialog.oneUsd')}</span>.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="month"
                rules={{
                  validate: () => {
                    if (!monthSelection.month && !monthSelection.year) {
                      return t('validation.monthRequired');
                    }
                    if (monthSelection.month && !monthSelection.year) {
                      return t('validation.yearRequired');
                    }
                    if (!monthSelection.month && monthSelection.year) {
                      return t('validation.monthRequired');
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('dialog.monthLabel')}</FormLabel>
                    <FormControl>
                      <MonthSelect
                        value={field.value}
                        onChange={field.onChange}
                        onSelectionChange={setMonthSelection}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="currency_code"
                rules={{ required: t('validation.currencyRequired') }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('dialog.currencyLabel')}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t('dialog.currencyPlaceholder')} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CURRENCY_RATE_OPTIONS.map((currency) => (
                          <SelectItem key={currency.value} value={currency.value}>
                            {currency.longLabel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {field.value && (
                      <p className="text-sm text-muted-foreground">
                        {t('dialog.conversionDirection', { defaultValue: 'Rate' })}{' '}
                        <span className="font-medium text-foreground">
                          {form.watch('conversion_rate') || '...'} {field.value}
                        </span>
                      </p>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="conversion_rate"
                rules={{
                  required: t('validation.rateRequired'),
                  validate: (value) => {
                    const num = parseDecimalInput(value, RATE_INPUT_OPTIONS);
                    if (Number.isNaN(num) || num <= 0) {
                      return t('validation.ratePositive');
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('dialog.rateLabel')}</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="text"
                        inputMode="decimal"
                        placeholder={t('dialog.ratePlaceholder')}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  {t('dialog.cancel')}
                </Button>
                <Button type="submit">
                  {isEditMode ? t('dialog.update') : t('dialog.create')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
