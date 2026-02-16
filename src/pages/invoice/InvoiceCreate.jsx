import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, Check, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

import {
  getNextInvoiceNumber,
  createInvoice,
} from '@/redux/slices/invoiceSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';
import { fetchCurrencyRates, fetchCurrencyRate } from '@/redux/slices/currencySlice';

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';

const STEPS = [
  { number: 1, title: 'Basic Information', description: 'Customer and project details' },
  { number: 2, title: 'Financial Details', description: 'Revenue and amounts' },
  { number: 3, title: 'Review & Submit', description: 'Confirm invoice details' },
];

export default function InvoiceCreate() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);
  const [currentStep, setCurrentStep] = useState(1);
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState('');
  const [isLoadingNumber, setIsLoadingNumber] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conversionRate, setConversionRate] = useState(null);
  const [conversionRateError, setConversionRateError] = useState('');
  const [usdRevenue, setUsdRevenue] = useState(0);

  const form = useForm({
    defaultValues: {
      customer_id: '',
      project_id: '',
      invoice_month: '',
      invoice_date: new Date().toISOString().split('T')[0],
      po_number: '',
      currency: 'INR',
      gross_revenue: '',
      reimbursement: '0',
      apply_gst: false,
    },
  });

  const watchedValues = form.watch();
  const selectedProject = projects.find((p) => p.id === watchedValues.project_id);
  const selectedCustomer = customers.find((c) => c.id === watchedValues.customer_id);

  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
    dispatch(fetchCurrencyRates());

    // Get next invoice number
    const fetchNumber = async () => {
      try {
        const result = await dispatch(getNextInvoiceNumber()).unwrap();
        setNextInvoiceNumber(result.next_invoice_number);
      } catch {
        toast.error('Failed to get next invoice number');
      } finally {
        setIsLoadingNumber(false);
      }
    };
    fetchNumber();
  }, [dispatch]);

  // Auto-apply GST based on project
  useEffect(() => {
    if (selectedProject) {
      form.setValue('apply_gst', selectedProject.gst_applicable);
    }
  }, [selectedProject, form]);

  // Currency conversion effect
  useEffect(() => {
    const fetchConversion = async () => {
      if (watchedValues.invoice_month && watchedValues.currency) {
        if (watchedValues.currency === 'USD') {
          setConversionRate(1);
          setConversionRateError('');
          const grossRevenue = parseFloat(watchedValues.gross_revenue) || 0;
          setUsdRevenue(grossRevenue);
          return;
        }

        try {
          setConversionRateError('');
          const result = await dispatch(fetchCurrencyRate({
            month: watchedValues.invoice_month,
            currency: watchedValues.currency
          })).unwrap();
          
          if (result.data && result.data.conversion_rate) {
            setConversionRate(result.data.conversion_rate);
            
            // Calculate USD revenue
            const grossRevenue = parseFloat(watchedValues.gross_revenue) || 0;
            if (grossRevenue > 0) {
              const usd = grossRevenue / result.data.conversion_rate;
              setUsdRevenue(usd);
            }
          } else {
            setConversionRateError(
              `No conversion rate found for ${watchedValues.currency} in ${watchedValues.invoice_month}`
            );
            setConversionRate(null);
            setUsdRevenue(0);
          }
        } catch (err) {
          setConversionRateError(`Failed to fetch conversion rate: ${err.message || 'Unknown error'}`);
          setConversionRate(null);
          setUsdRevenue(0);
        }
      } else {
        setConversionRate(null);
        setConversionRateError('');
        setUsdRevenue(0);
      }
    };

    fetchConversion();
  }, [watchedValues.invoice_month, watchedValues.currency, watchedValues.gross_revenue, dispatch]);

  // Calculate totals
  const calculateTotals = () => {
    const grossRevenue = parseFloat(watchedValues.gross_revenue) || 0;
    const reimbursement = parseFloat(watchedValues.reimbursement) || 0;
    
    // Sale Value = Gross Revenue + Reimbursement
    const saleValue = grossRevenue + reimbursement;
    
    // GST = Sale Value × 0.18 IF project has GST applicable
    const gstAmount = watchedValues.apply_gst ? saleValue * 0.18 : 0;
    
    // Total Invoice Value = ROUND(Sale Value + GST, 2)
    const totalAmount = Math.round((saleValue + gstAmount) * 100) / 100;

    return {
      grossRevenue,
      reimbursement,
      saleValue,
      gstAmount,
      totalAmount,
      usdRevenue,
    };
  };

  const totals = calculateTotals();

  // Invoice date validation
  const validateInvoiceDate = (value) => {
    const selectedDate = new Date(value);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (selectedDate > today) {
      return 'Invoice date cannot be in the future';
    }
    return true;
  };

  const validateStep = async (step) => {
    let fieldsToValidate = [];

    if (step === 1) {
      fieldsToValidate = ['customer_id', 'project_id', 'invoice_month', 'invoice_date'];
    } else if (step === 2) {
      fieldsToValidate = ['currency', 'gross_revenue'];
    }

    const isValid = await form.trigger(fieldsToValidate);
    return isValid;
  };

  const handleNext = async () => {
    const isValid = await validateStep(currentStep);
    if (isValid && currentStep < 3) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const onSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      const payload = {
        customer_id: data.customer_id,
        project_id: data.project_id,
        invoice_month: data.invoice_month,
        invoice_date: data.invoice_date,
        po_number: data.po_number || null,
        currency: data.currency,
        gross_revenue: parseFloat(data.gross_revenue),
        reimbursement: parseFloat(data.reimbursement),
        gst_amount: totals.gstAmount,
        total_amount: totals.totalAmount,
        credit_period_days: selectedCustomer?.credit_period_days || 30,
      };

      const result = await dispatch(createInvoice(payload)).unwrap();
      toast.success('Invoice created successfully');
      navigate(`/invoice/invoices/${result.id}`);
    } catch (err) {
      toast.error(err?.message || 'Failed to create invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingNumber) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-96 w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/invoices/list')}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Invoices
          </Button>
        </div>
        <h1 className="text-3xl font-semibold text-foreground">Create Invoice</h1>
        <p className="text-muted-foreground">
          Invoice Number: <span className="font-medium text-foreground">{nextInvoiceNumber}</span>
        </p>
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
                  <h2 className="text-xl font-semibold">Basic Information</h2>

                  <FormField
                    control={form.control}
                    name="customer_id"
                    rules={{ required: 'Customer is required' }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Customer *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select customer" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {customers.map((customer) => (
                              <SelectItem key={customer.id} value={customer.id}>
                                {customer.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="project_id"
                    rules={{ required: 'Project is required' }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Project *</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          disabled={!watchedValues.customer_id}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select project" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {projects
                              .filter((p) => p.customer_id === watchedValues.customer_id)
                              .map((project) => (
                                <SelectItem key={project.id} value={project.id}>
                                  {project.name}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          Projects filtered by selected customer
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="invoice_month"
                      rules={{ required: 'Invoice month is required' }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Invoice Month *</FormLabel>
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
                        required: 'Invoice date is required',
                        validate: validateInvoiceDate
                      }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Invoice Date *</FormLabel>
                          <FormControl>
                            <Input {...field} type="date" />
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
                        <FormLabel>PO Number (Optional)</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Purchase Order Number" />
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
                  <h2 className="text-xl font-semibold">Financial Details</h2>

                  <FormField
                    control={form.control}
                    name="currency"
                    rules={{ required: 'Currency is required' }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Currency *</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select currency" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="INR">INR (₹)</SelectItem>
                            <SelectItem value="USD">USD ($)</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="gross_revenue"
                    rules={{
                      required: 'Gross revenue is required',
                      validate: (value) => {
                        const num = parseFloat(value);
                        if (isNaN(num) || num <= 0) {
                          return 'Gross revenue must be a positive number';
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Gross Revenue *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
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
                        const num = parseFloat(value);
                        if (isNaN(num) || num < 0) {
                          return 'Reimbursement must be a positive number or zero';
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Reimbursement (Optional)</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                          />
                        </FormControl>
                        <FormDescription>
                          Additional reimbursable expenses
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="apply_gst"
                    render={({ field }) => (
                      <FormItem className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel className="text-base">Apply GST (18%)</FormLabel>
                          <FormDescription>
                            {selectedProject?.gst_applicable
                              ? 'Project has GST enabled'
                              : 'Toggle to apply GST to this invoice'}
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        </FormControl>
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
                    <h3 className="font-medium">Calculation Preview</h3>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Gross Revenue:</span>
                        <CurrencyDisplay amount={totals.grossRevenue} currency={watchedValues.currency} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Reimbursement:</span>
                        <CurrencyDisplay amount={totals.reimbursement} currency={watchedValues.currency} />
                      </div>
                      <div className="flex justify-between font-medium">
                        <span className="text-muted-foreground">Sale Value:</span>
                        <CurrencyDisplay amount={totals.saleValue} currency={watchedValues.currency} />
                      </div>
                      {watchedValues.apply_gst && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">GST (18%):</span>
                          <CurrencyDisplay amount={totals.gstAmount} currency={watchedValues.currency} />
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t font-medium text-base">
                        <span>Total Invoice Value:</span>
                        <CurrencyDisplay amount={totals.totalAmount} currency={watchedValues.currency} />
                      </div>
                      
                      {/* USD Conversion Display */}
                      {conversionRate && watchedValues.currency !== 'USD' && (
                        <>
                          <div className="flex justify-between pt-2 border-t text-xs text-muted-foreground">
                            <span>Conversion Rate ({watchedValues.currency} → USD):</span>
                            <span>{conversionRate.toFixed(4)}</span>
                          </div>
                          <div className="flex justify-between text-xs font-medium text-blue-600">
                            <span>Revenue in USD:</span>
                            <span>${totals.usdRevenue.toFixed(2)}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Review & Submit */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold">Review & Submit</h2>

                  <div className="rounded-lg border bg-card p-4 space-y-4">
                    <div>
                      <h3 className="font-medium mb-2">Basic Information</h3>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Customer:</span>
                          <p className="font-medium">{selectedCustomer?.name}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Project:</span>
                          <p className="font-medium">{selectedProject?.name}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Invoice Month:</span>
                          <p className="font-medium">{watchedValues.invoice_month}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Invoice Date:</span>
                          <p className="font-medium">{watchedValues.invoice_date}</p>
                        </div>
                        {watchedValues.po_number && (
                          <div>
                            <span className="text-muted-foreground">PO Number:</span>
                            <p className="font-medium">{watchedValues.po_number}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="border-t pt-4">
                      <h3 className="font-medium mb-2">Financial Details</h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Currency:</span>
                          <span className="font-medium">{watchedValues.currency}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Gross Revenue:</span>
                          <CurrencyDisplay amount={totals.grossRevenue} currency={watchedValues.currency} />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Reimbursement:</span>
                          <CurrencyDisplay amount={totals.reimbursement} currency={watchedValues.currency} />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Sale Value:</span>
                          <CurrencyDisplay amount={totals.saleValue} currency={watchedValues.currency} />
                        </div>
                        {watchedValues.apply_gst && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">GST (18%):</span>
                            <CurrencyDisplay amount={totals.gstAmount} currency={watchedValues.currency} />
                          </div>
                        )}
                        <div className="flex justify-between pt-2 border-t font-medium text-base">
                          <span>Total Amount:</span>
                          <CurrencyDisplay amount={totals.totalAmount} currency={watchedValues.currency} />
                        </div>
                        <div className="flex justify-between pt-2 border-t font-medium text-base">
                          <span>Outstanding:</span>
                          <CurrencyDisplay amount={totals.totalAmount} currency={watchedValues.currency} />
                        </div>
                      </div>
                    </div>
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
                  Back
                </Button>

                {currentStep < 3 ? (
                  <Button type="button" onClick={handleNext}>
                    Next
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Creating...' : 'Create Invoice'}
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
