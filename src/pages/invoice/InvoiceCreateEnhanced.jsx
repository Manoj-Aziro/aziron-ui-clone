
import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, Check, AlertCircle, Save } from 'lucide-react';
import { toast } from 'sonner';
import { getCurrentMonthInputValue } from '@/lib/dateHelpers';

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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';

const STEPS = [
  { number: 1, title: 'Basic Information', description: 'Customer and project details' },
  { number: 2, title: 'Financial Details', description: 'Revenue and amounts' },
  { number: 3, title: 'Review & Submit', description: 'Confirm invoice details' },
];

export default function InvoiceCreateEnhanced() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);
  const { rates: currencyRates } = useSelector((state) => state.currency);
  
  const [currentStep, setCurrentStep] = useState(1);
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState('');
  const [isLoadingNumber, setIsLoadingNumber] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conversionRate, setConversionRate] = useState(null);
  const [conversionRateError, setConversionRateError] = useState('');
  const [usdRevenue, setUsdRevenue] = useState(0);
  const [saveAsDraft, setSaveAsDraft] = useState(false);

  const form = useForm({
    defaultValues: {
      customer_id: '',
      project_id: '',
      invoice_month: getCurrentMonthInputValue(),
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

  // Fetch initial data
  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
    dispatch(fetchCurrencyRates());

    const fetchNumber = async () => {
      try {
        const result = await dispatch(getNextInvoiceNumber()).unwrap();
        setNextInvoiceNumber(result.next_invoice_number);
      } catch (err) {
        toast.error('Failed to get next invoice number');
      } finally {
        setIsLoadingNumber(false);
      }
    };
    fetchNumber();
  }, [dispatch]);

  // Auto-populate fields from project and customer
  useEffect(() => {
    if (selectedProject && selectedCustomer) {
      form.setValue('apply_gst', selectedProject.gst_applicable);
    }
  }, [selectedProject, selectedCustomer, form]);

  // Clear project when customer changes
  useEffect(() => {
    if (watchedValues.customer_id) {
      const currentProject = projects.find(p => p.id === watchedValues.project_id);
      if (currentProject && currentProject.customer_id !== watchedValues.customer_id) {
        form.setValue('project_id', '');
      }
    }
  }, [watchedValues.customer_id, watchedValues.project_id, projects, form]);

  // Fetch and calculate USD conversion
  useEffect(() => {
    const fetchConversion = async () => {
      if (watchedValues.invoice_month && watchedValues.currency && watchedValues.currency !== 'USD') {
        try {
          setConversionRateError('');
          const result = await dispatch(fetchCurrencyRate({
            month: watchedValues.invoice_month,
            currency: watchedValues.currency
          })).unwrap();
          
          if (result.data && result.data.conversion_rate) {
            setConversionRate(result.data.conversion_rate);
            const grossRevenue = parseFloat(watchedValues.gross_revenue) || 0;
            if (grossRevenue > 0) {
              const usd = grossRevenue / result.data.conversion_rate;
              setUsdRevenue(usd);
            }
          } else {
            setConversionRateError(`No conversion rate found for ${watchedValues.currency} in ${watchedValues.invoice_month}`);
            setConversionRate(null);
            setUsdRevenue(0);
          }
        } catch (err) {
          setConversionRateError(`Failed to fetch conversion rate: ${err.message || 'Unknown error'}`);
          setConversionRate(null);
          setUsdRevenue(0);
        }
      } else if (watchedValues.currency === 'USD') {
        setConversionRate(1);
        setConversionRateError('');
        const grossRevenue = parseFloat(watchedValues.gross_revenue) || 0;
        setUsdRevenue(grossRevenue);
      } else {
        setConversionRate(null);
        setConversionRateError('');
        setUsdRevenue(0);
      }
    };

    fetchConversion();
  }, [watchedValues.invoice_month, watchedValues.currency, watchedValues.gross_revenue, dispatch]);

  // Calculate totals with proper rounding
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
    if (!value) return true;
    const selectedDate = new Date(value);
    if (Number.isNaN(selectedDate.getTime())) return 'Invalid invoice date';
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
        status: saveAsDraft ? 'draft' : 'submitted',
      };

      const result = await dispatch(createInvoice(payload)).unwrap();
      toast.success(`Invoice ${saveAsDraft ? 'saved as draft' : 'created'} successfully`);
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

  // Filter projects by selected customer
  const filteredProjects = watchedValues.customer_id
    ? projects.filter((p) => p.customer_id === watchedValues.customer_id)
    : [];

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
                            {filteredProjects.map((project) => (
                              <SelectItem key={project.id} value={project.id}>
                                {project.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          {!watchedValues.customer_id 
                            ? 'Please select a customer first'
                            : `${filteredProjects.length} project(s) available for this customer`
                          }
                        </Form
