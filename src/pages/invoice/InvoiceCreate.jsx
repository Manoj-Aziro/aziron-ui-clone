import { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, Check, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { INVOICE_CURRENCY_OPTIONS } from '@/constants';
import { parseDecimalInput, parseDecimalInputOrZero } from '@/lib/decimalInput';
import { getCurrentMonthInputValue } from '@/lib/dateHelpers';
import { getErrorMessage } from '@/lib/getErrorMessage';

import { createInvoice } from '@/redux/slices/invoiceSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchAllProjects } from '@/redux/slices/projectSlice';
import { fetchCurrencyRates, fetchCurrencyRate } from '@/redux/slices/currencySlice';
import { getProjects } from '@/services/invoiceApiService';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { resolveInvoiceId } from './shared/invoiceIdentity';

const getSteps = (t) => [
  {
    number: 1,
    title: t('create.steps.basicInfo.title'),
    description: t('create.steps.basicInfo.description'),
  },
  {
    number: 2,
    title: t('create.steps.financialDetails.title'),
    description: t('create.steps.financialDetails.description'),
  },
  {
    number: 3,
    title: t('create.steps.review.title'),
    description: t('create.steps.review.description'),
  },
  {
    number: 4,
    title: t('create.steps.confirmation.title'),
    description: t('create.steps.confirmation.description'),
  },
];
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };

export default function InvoiceCreate() {
  const { t } = useTranslation(['invoice-form', 'invoice-common']);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const STEPS = getSteps(t);
  const { allCustomers } = useSelector((state) => state.customer);
  const { allProjects } = useSelector((state) => state.project);
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFinalConfirmationChecked, setIsFinalConfirmationChecked] = useState(false);
  const [conversionRate, setConversionRate] = useState(null);
  const [conversionRateError, setConversionRateError] = useState('');
  const [isFetchingConversionRate, setIsFetchingConversionRate] = useState(false);
  const conversionRateCacheRef = useRef({});
  const [usdRevenue, setUsdRevenue] = useState(0);
  const [customerProjects, setCustomerProjects] = useState([]);
  const [customerProjectsLoading, setCustomerProjectsLoading] = useState(false);

  const form = useForm({
    defaultValues: {
      invoice_number: '',
      customer_id: '',
      project_id: '',
      invoice_month: getCurrentMonthInputValue(),
      invoice_date: new Date().toISOString().split('T')[0],
      invoiced_until: '',
      po_number: '',
      num_resources: '',
      currency: 'INR',
      gross_revenue: '',
      reimbursement: '0',
      notes: '',
    },
  });

  const watchedValues = form.watch();
  const selectedProject =
    customerProjects.find((p) => p.id === watchedValues.project_id) ??
    allProjects.find((p) => p.id === watchedValues.project_id);
  const selectedCustomer = allCustomers.find((c) => c.id === watchedValues.customer_id);

  useEffect(() => {
    dispatch(fetchAllCustomers());
    dispatch(fetchAllProjects());
    dispatch(fetchCurrencyRates());
  }, [dispatch]);

  // When customer changes, fetch ALL projects for that customer directly (bypasses pagination).
  useEffect(() => {
    if (!watchedValues.customer_id) {
      setCustomerProjects([]);
      return;
    }
    let cancelled = false;
    setCustomerProjectsLoading(true);
    getProjects({ customer_id: watchedValues.customer_id })
      .then((res) => {
        if (!cancelled) setCustomerProjects(res?.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setCustomerProjects([]);
      })
      .finally(() => {
        if (!cancelled) setCustomerProjectsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [watchedValues.customer_id]);

  // Warm the invoice detail chunk to avoid a full-screen Suspense flash after create.
  useEffect(() => {
    import('@/pages/invoice/InvoiceDetail');
  }, []);

  // Keep project selection valid when customer changes.
  useEffect(() => {
    if (!watchedValues.project_id) return;
    const currentProject = customerProjects.find(
      (project) => project.id === watchedValues.project_id
    );
    if (!currentProject || currentProject.customer_id !== watchedValues.customer_id) {
      form.setValue('project_id', '');
    }
  }, [watchedValues.customer_id, watchedValues.project_id, customerProjects, form]);

  // Auto-select currency when customer changes
  useEffect(() => {
    if (selectedCustomer?.supported_currencies?.length > 0) {
      // Auto-select first supported currency if current currency is not supported
      const currentCurrency = watchedValues.currency;
      const isCurrencySupported = selectedCustomer.supported_currencies.includes(currentCurrency);

      if (!isCurrencySupported) {
        form.setValue('currency', selectedCustomer.supported_currencies[0]);
      }
    }
  }, [selectedCustomer, watchedValues.currency, form]);

  // Effect 1: Fetch conversion rate ONLY when month or currency changes.
  // gross_revenue is intentionally excluded — it has no bearing on the rate.
  useEffect(() => {
    const month = watchedValues.invoice_month;
    const currency = watchedValues.currency;

    if (!month || !currency) {
      setConversionRate(null);
      setConversionRateError('');
      setIsFetchingConversionRate(false);
      return;
    }

    if (currency === 'USD') {
      setConversionRate(1);
      setConversionRateError('');
      setIsFetchingConversionRate(false);
      return;
    }

    const cacheKey = `${currency}-${month}`;
    const cached = conversionRateCacheRef.current[cacheKey];
    if (cached !== undefined) {
      // Already fetched — reuse cached value, no API call needed.
      if (cached === null) {
        setConversionRate(null);
        setUsdRevenue(0);
        setConversionRateError(`No conversion rate found for ${currency} in ${month}`);
      } else {
        setConversionRate(cached);
        setConversionRateError('');
      }
      setIsFetchingConversionRate(false);
      return;
    }

    let isActive = true;
    setIsFetchingConversionRate(true);
    setConversionRateError('');

    dispatch(fetchCurrencyRate({ month, currency }))
      .unwrap()
      .then((result) => {
        if (!isActive) return;
        const rate = result?.data?.conversion_rate ?? null;
        conversionRateCacheRef.current[cacheKey] = rate;
        if (rate) {
          setConversionRate(rate);
        } else {
          setConversionRate(null);
          setConversionRateError(`No conversion rate found for ${currency} in ${month}`);
        }
      })
      .catch((err) => {
        if (!isActive) return;
        setConversionRate(null);
        setConversionRateError(
          `Failed to fetch conversion rate: ${err?.message || err?.error || 'Unknown error'}`
        );
      })
      .finally(() => {
        if (isActive) setIsFetchingConversionRate(false);
      });

    return () => {
      isActive = false;
    };
  }, [dispatch, watchedValues.currency, watchedValues.invoice_month]);

  // Effect 2: Recalculate USD revenue whenever gross_revenue or the cached rate changes.
  // Pure math — never hits the network.
  useEffect(() => {
    const grossRevenue = parseDecimalInputOrZero(watchedValues.gross_revenue, MONEY_INPUT_OPTIONS);
    if (!grossRevenue || !conversionRate) {
      setUsdRevenue(0);
      return;
    }
    setUsdRevenue(watchedValues.currency === 'USD' ? grossRevenue : grossRevenue / conversionRate);
  }, [watchedValues.gross_revenue, watchedValues.currency, conversionRate]);

  // Calculate totals
  const calculateTotals = () => {
    const grossRevenue = parseDecimalInputOrZero(watchedValues.gross_revenue, MONEY_INPUT_OPTIONS);
    const reimbursement = parseDecimalInputOrZero(watchedValues.reimbursement, MONEY_INPUT_OPTIONS);

    // Sale Value = Gross Revenue + Reimbursement
    const saleValue = grossRevenue + reimbursement;

    // GST
    const applyGst = selectedProject?.gst_applicable ?? false;
    const gstPercentage = parseDecimalInputOrZero(
      selectedProject?.gst_percentage,
      MONEY_INPUT_OPTIONS
    );
    const gstAmount = applyGst ? Math.round(saleValue * (gstPercentage / 100) * 100) / 100 : 0;

    // Total Invoice Value = ROUND(Sale Value + GST, 2)
    const totalAmount = Math.round((saleValue + gstAmount) * 100) / 100;

    return {
      grossRevenue,
      reimbursement,
      saleValue,
      applyGst,
      gstPercentage,
      gstAmount,
      totalAmount,
      usdRevenue,
    };
  };

  const totals = calculateTotals();

  // Invoice date validation
  const validateInvoiceDate = (value) => {
    if (!value) return true;
    const [year, month, day] = value.split('-').map(Number);
    const selectedDate = new Date(year, (month || 1) - 1, day || 1);

    if (Number.isNaN(selectedDate.getTime())) {
      return t('create.fields.invoiceDate.invalid');
    }
    return true;
  };

  const validateStep = async (step) => {
    let fieldsToValidate = [];

    if (step === 1) {
      fieldsToValidate = [
        'invoice_number',
        'customer_id',
        'project_id',
        'invoice_month',
        'invoice_date',
      ];
    } else if (step === 2) {
      fieldsToValidate = ['currency', 'gross_revenue'];
    }

    const isValid = await form.trigger(fieldsToValidate);
    return isValid;
  };

  const handleNext = async () => {
    const isValid = await validateStep(currentStep);
    if (isValid && currentStep < STEPS.length) {
      if (currentStep === 2 && (isFetchingConversionRate || conversionRateError)) {
        toast.error(
          conversionRateError ||
            t('create.toast.conversionRateMissing', {
              defaultValue: 'Conversion rate is not yet available. Please wait.',
            })
        );
        return;
      }
      const nextStep = currentStep + 1;
      if (nextStep === STEPS.length) {
        setIsFinalConfirmationChecked(false);
      }
      setCurrentStep(nextStep);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const onSubmit = async (data) => {
    if (currentStep !== STEPS.length) {
      toast.error(t('create.toast.completeSteps'));
      return;
    }
    if (!isFinalConfirmationChecked) {
      toast.error(t('create.toast.confirmReview'));
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        invoice_number: data.invoice_number.trim(),
        customer_id: data.customer_id,
        project_id: data.project_id,
        month: data.invoice_month,
        invoice_date: data.invoice_date,
        invoiced_until: data.invoiced_until || null,
        po_number: data.po_number || null,
        num_resources: data.num_resources ? Number.parseInt(data.num_resources, 10) : null,
        currency: data.currency,
        gross_revenue: parseDecimalInput(data.gross_revenue, MONEY_INPUT_OPTIONS),
        reimbursement_amount: parseDecimalInputOrZero(data.reimbursement, MONEY_INPUT_OPTIONS),
        gst_amount: totals.gstAmount,
        remarks: data.notes || null,
      };

      const result = await dispatch(createInvoice(payload)).unwrap();
      const invoiceId = resolveInvoiceId(result);
      toast.success(t('create.toast.createdSuccess'));

      if (!invoiceId) {
        toast.error(t('create.toast.createdButMissingId'));
        navigate('/invoices/list');
        return;
      }

      navigate(`/invoices/${invoiceId}`);
    } catch (err) {
      toast.error(getErrorMessage(err, t('create.error')));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/invoices/list')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t('create.backToList')}
          </Button>
        </div>
        <h1 className="text-3xl font-semibold text-foreground" data-testid="create-invoice-heading">
          {t('create.title')}
        </h1>
        <p className="text-muted-foreground">{t('create.subtitle')}</p>
      </header>

      {/* Progress Steps */}
      <div className="flex items-center justify-between max-w-3xl mx-auto">
        {STEPS.map((step, index) => (
          <div key={step.number} className="flex items-center flex-1">
            <div className="flex flex-col items-center">
              <div
                className={`flex items-center justify-center w-10 h-10 rounded-full border-2 ${
                  currentStep >= step.number
                    ? 'border-az-primary bg-az-primary text-white'
                    : 'border-border bg-card text-muted-foreground'
                }`}
              >
                {currentStep > step.number ? (
                  <Check className="h-5 w-5" />
                ) : (
                  <span>{step.number}</span>
                )}
              </div>
              <div className="mt-2 text-center">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-xs text-muted-foreground">{step.description}</p>
              </div>
            </div>
            {index < STEPS.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-4 ${
                  currentStep > step.number ? 'bg-az-primary' : 'bg-border'
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Form */}
      <div className="max-w-3xl mx-auto">
        <div className="rounded-lg border bg-card p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Step 1: Basic Information */}
              {currentStep === 1 && (
                <div className="space-y-4">
                  <h2 data-testid="invoice-step-title" className="text-xl font-semibold">
                    {t('create.steps.basicInfo.title')}
                  </h2>

                  <FormField
                    control={form.control}
                    name="invoice_number"
                    rules={{
                      required: t('create.fields.invoiceNumber.required'),
                      validate: (value) => {
                        if (!value?.trim()) {
                          return t('create.fields.invoiceNumber.required');
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.invoiceNumber.label')} *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder={t('create.fields.invoiceNumber.placeholder')}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="customer_id"
                    rules={{ required: t('create.fields.customer.required') }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.customer.label')} *</FormLabel>
                        <FormControl>
                          <EntitySearchSelect
                            value={field.value}
                            onValueChange={field.onChange}
                            placeholder={t('create.fields.customer.placeholder')}
                            searchPlaceholder={t('create.fields.customer.searchPlaceholder')}
                            emptyText={t('create.fields.customer.emptyText')}
                            options={allCustomers.map((customer) => ({
                              value: customer.id,
                              label: customer.name,
                            }))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="project_id"
                    rules={{ required: t('create.fields.project.required') }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.project.label')} *</FormLabel>
                        <FormControl>
                          <EntitySearchSelect
                            value={field.value}
                            onValueChange={field.onChange}
                            disabled={!watchedValues.customer_id || customerProjectsLoading}
                            placeholder={
                              customerProjectsLoading
                                ? t('create.fields.project.loadingPlaceholder')
                                : t('create.fields.project.placeholder')
                            }
                            searchPlaceholder={t('create.fields.project.searchPlaceholder')}
                            emptyText={t('create.fields.project.emptyText')}
                            options={customerProjects.map((project) => ({
                              value: project.id,
                              label: project.name,
                            }))}
                          />
                        </FormControl>
                        <FormDescription>{t('create.fields.project.description')}</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="invoice_month"
                      rules={{ required: t('create.fields.invoiceMonth.required') }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('create.fields.invoiceMonth.label')} *</FormLabel>
                          <FormControl>
                            <Input {...field} type="month" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="invoice_date"
                      rules={{
                        required: t('create.fields.invoiceDate.required'),
                        validate: validateInvoiceDate,
                      }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('create.fields.invoiceDate.label')} *</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="invoiced_until"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('create.fields.invoicedUntil.label')}</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="num_resources"
                      rules={{
                        validate: (value) => {
                          if (!value) return true;
                          const num = Number.parseInt(value, 10);
                          if (!Number.isInteger(num) || num < 0) {
                            return t('create.fields.numResources.invalid');
                          }
                          return true;
                        },
                      }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('create.fields.numResources.label')}</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="number"
                              min="0"
                              step="1"
                              placeholder={t('create.fields.numResources.placeholder')}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="po_number"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.poNumber.label')}</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder={t('create.fields.poNumber.placeholder')} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.notes.label')}</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            rows={3}
                            placeholder={t('create.fields.notes.placeholder')}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}

              {/* Step 2: Financial Details */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold">
                    {t('create.steps.financialDetails.title')}
                  </h2>

                  {/* GST info derived from selected project */}
                  {selectedProject && (
                    <div
                      className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${
                        selectedProject.gst_applicable
                          ? 'border-green-200 bg-green-50 text-green-800'
                          : 'border-muted bg-muted/30 text-muted-foreground'
                      }`}
                    >
                      <span className="font-medium">
                        {selectedProject.gst_applicable
                          ? t('create.gstInfo.applied', {
                              percentage: selectedProject.gst_percentage ?? 0,
                            })
                          : t('create.gstInfo.notApplied')}
                      </span>
                      <span className="ml-auto text-xs opacity-70">
                        {t('create.gstInfo.project', { name: selectedProject.name })}
                      </span>
                    </div>
                  )}

                  <FormField
                    control={form.control}
                    name="currency"
                    rules={{ required: t('create.fields.currency.required') }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.currency.label')} *</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          disabled={!selectedCustomer}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue
                                placeholder={
                                  selectedCustomer
                                    ? t('create.fields.currency.placeholder')
                                    : t('create.fields.currency.placeholderNoCustomer')
                                }
                              />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {selectedCustomer?.supported_currencies?.length > 0 ? (
                              selectedCustomer.supported_currencies.map((currencyCode) => {
                                const currencyOption = INVOICE_CURRENCY_OPTIONS.find(
                                  (opt) => opt.value === currencyCode
                                );
                                return currencyOption ? (
                                  <SelectItem
                                    key={currencyOption.value}
                                    value={currencyOption.value}
                                  >
                                    {currencyOption.shortLabel}
                                  </SelectItem>
                                ) : null;
                              })
                            ) : (
                              <SelectItem value="" disabled>
                                {t('create.fields.currency.noCurrencies')}
                              </SelectItem>
                            )}
                          </SelectContent>
                        </Select>
                        <FormDescription>{t('create.fields.currency.description')}</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="gross_revenue"
                    rules={{
                      required: t('create.fields.grossRevenue.required'),
                      validate: (value) => {
                        const num = parseDecimalInput(value, MONEY_INPUT_OPTIONS);
                        if (Number.isNaN(num) || num <= 0) {
                          return t('create.fields.grossRevenue.invalid');
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.grossRevenue.label')} *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="text"
                            inputMode="decimal"
                            placeholder={t('create.fields.grossRevenue.placeholder')}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="reimbursement"
                    rules={{
                      validate: (value) => {
                        if (!value) return true;
                        const num = parseDecimalInput(value, MONEY_INPUT_OPTIONS);
                        if (Number.isNaN(num) || num < 0) {
                          return t('create.fields.reimbursement.invalid');
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('create.fields.reimbursement.label')}</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="text"
                            inputMode="decimal"
                            placeholder={t('create.fields.reimbursement.placeholder')}
                          />
                        </FormControl>
                        <FormDescription>
                          {t('create.fields.reimbursement.description')}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Currency Conversion Rate Warning */}
                  {conversionRateError && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{conversionRateError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Live Calculation Preview */}
                  <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                    <h3 className="font-medium">{t('create.calculationPreview.title')}</h3>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          {t('create.calculationPreview.grossRevenue')}
                        </span>
                        <CurrencyDisplay
                          amount={totals.grossRevenue}
                          currency={watchedValues.currency}
                        />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          {t('create.calculationPreview.reimbursement')}
                        </span>
                        <CurrencyDisplay
                          amount={totals.reimbursement}
                          currency={watchedValues.currency}
                        />
                      </div>
                      <div className="flex justify-between font-medium">
                        <span className="text-muted-foreground">
                          {t('create.calculationPreview.saleValue')}
                        </span>
                        <CurrencyDisplay
                          amount={totals.saleValue}
                          currency={watchedValues.currency}
                        />
                      </div>
                      {totals.applyGst && (
                        <div className="flex justify-between text-sm font-medium text-green-700 bg-green-50 rounded px-2 py-1">
                          <span>
                            {t('create.calculationPreview.gst', {
                              percentage: totals.gstPercentage,
                            })}
                          </span>
                          <CurrencyDisplay
                            amount={totals.gstAmount}
                            currency={watchedValues.currency}
                          />
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t font-medium text-base">
                        <span>
                          {t(
                            totals.applyGst
                              ? 'create.calculationPreview.totalInvoiceValueInclGst'
                              : 'create.calculationPreview.totalInvoiceValue'
                          )}
                        </span>
                        <CurrencyDisplay
                          amount={totals.totalAmount}
                          currency={watchedValues.currency}
                        />
                      </div>

                      {/* USD Conversion Display */}
                      {conversionRate && watchedValues.currency !== 'USD' && (
                        <>
                          <div className="flex justify-between pt-2 border-t text-xs text-muted-foreground">
                            <span>
                              {t('create.calculationPreview.conversionRate', {
                                from: watchedValues.currency,
                                to: 'USD',
                              })}
                            </span>
                            <span>{conversionRate.toFixed(4)}</span>
                          </div>
                          <div className="flex justify-between text-xs font-medium text-blue-600">
                            <span>{t('create.calculationPreview.revenueInUsd')}</span>
                            <span>${totals.usdRevenue.toFixed(2)}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Review Details */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold">{t('create.review.title')}</h2>

                  <div className="rounded-lg border bg-card p-4 space-y-4">
                    <div>
                      <h3 className="font-medium mb-2">{t('create.review.basicInfo')}</h3>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">
                            {t('create.review.invoiceNumber')}
                          </span>
                          <p className="font-medium">{watchedValues.invoice_number}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">
                            {t('create.review.customer')}
                          </span>
                          <p className="font-medium">{selectedCustomer?.name}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">
                            {t('create.review.project')}
                          </span>
                          <p className="font-medium">{selectedProject?.name}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">
                            {t('create.review.invoiceMonth')}
                          </span>
                          <p className="font-medium">{watchedValues.invoice_month}</p>
                        </div>
                        {watchedValues.invoiced_until && (
                          <div>
                            <span className="text-muted-foreground">
                              {t('create.review.invoicedUntil')}
                            </span>
                            <p className="font-medium">{watchedValues.invoiced_until}</p>
                          </div>
                        )}
                        <div>
                          <span className="text-muted-foreground">
                            {t('create.review.invoiceDate')}
                          </span>
                          <p className="font-medium">{watchedValues.invoice_date}</p>
                        </div>
                        {watchedValues.num_resources && (
                          <div>
                            <span className="text-muted-foreground">
                              {t('create.review.numResources')}
                            </span>
                            <p className="font-medium">{watchedValues.num_resources}</p>
                          </div>
                        )}
                        {watchedValues.po_number && (
                          <div>
                            <span className="text-muted-foreground">
                              {t('create.review.poNumber')}
                            </span>
                            <p className="font-medium">{watchedValues.po_number}</p>
                          </div>
                        )}
                        {watchedValues.notes && (
                          <div className="col-span-2">
                            <span className="text-muted-foreground">
                              {t('create.review.notes')}
                            </span>
                            <p className="font-medium whitespace-pre-wrap">{watchedValues.notes}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="border-t pt-4">
                      <h3 className="font-medium mb-2">{t('create.review.financialDetails')}</h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t('create.review.currency')}
                          </span>
                          <span className="font-medium">{watchedValues.currency}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t('create.review.grossRevenue')}
                          </span>
                          <CurrencyDisplay
                            amount={totals.grossRevenue}
                            currency={watchedValues.currency}
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t('create.review.reimbursement')}
                          </span>
                          <CurrencyDisplay
                            amount={totals.reimbursement}
                            currency={watchedValues.currency}
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t('create.review.saleValue')}
                          </span>
                          <CurrencyDisplay
                            amount={totals.saleValue}
                            currency={watchedValues.currency}
                          />
                        </div>
                        <div className="flex justify-between pt-2 border-t font-medium text-base">
                          <span>{t('create.review.totalAmount')}</span>
                          <CurrencyDisplay
                            amount={totals.totalAmount}
                            currency={watchedValues.currency}
                          />
                        </div>
                        <div className="flex justify-between pt-2 border-t font-medium text-base">
                          <span>{t('create.review.outstanding')}</span>
                          <CurrencyDisplay
                            amount={totals.totalAmount}
                            currency={watchedValues.currency}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Final Confirmation */}
              {currentStep === 4 && (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold">{t('create.confirmation.title')}</h2>
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{t('create.confirmation.alert')}</AlertDescription>
                  </Alert>

                  <div className="rounded-lg border bg-muted/30 p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {t('create.confirmation.invoiceNumber')}
                      </span>
                      <span className="font-medium">{watchedValues.invoice_number}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {t('create.confirmation.customer')}
                      </span>
                      <span className="font-medium">{selectedCustomer?.name || '-'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {t('create.confirmation.project')}
                      </span>
                      <span className="font-medium">{selectedProject?.name || '-'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        {t('create.confirmation.totalAmount')}
                      </span>
                      <CurrencyDisplay
                        amount={totals.totalAmount}
                        currency={watchedValues.currency}
                      />
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-lg border p-4">
                    <Checkbox
                      id="invoice-final-confirmation"
                      checked={isFinalConfirmationChecked}
                      onCheckedChange={(checked) => setIsFinalConfirmationChecked(Boolean(checked))}
                    />
                    <label
                      htmlFor="invoice-final-confirmation"
                      className="text-sm leading-5 text-foreground cursor-pointer"
                    >
                      {t('create.confirmation.checkbox')}
                    </label>
                  </div>
                </div>
              )}

              {/* Navigation Buttons */}
              <div className="flex justify-between pt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBack}
                  disabled={currentStep === 1}
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  {t('create.navigation.back')}
                </Button>

                {currentStep < STEPS.length ? (
                  <Button
                    type="button"
                    onClick={handleNext}
                    disabled={
                      currentStep === 2 && (isFetchingConversionRate || !!conversionRateError)
                    }
                    title={
                      currentStep === 2 && conversionRateError ? conversionRateError : undefined
                    }
                  >
                    {currentStep === STEPS.length - 1
                      ? t('create.navigation.proceedToConfirmation')
                      : t('create.navigation.next')}
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={isSubmitting || !isFinalConfirmationChecked}>
                    {isSubmitting
                      ? t('create.navigation.creating')
                      : t('create.navigation.createInvoice')}
                  </Button>
                )}
              </div>
            </form>
          </Form>
        </div>
      </div>
    </section>
  );
}
