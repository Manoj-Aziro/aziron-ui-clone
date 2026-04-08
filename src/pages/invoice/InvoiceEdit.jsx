import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { INVOICE_CURRENCY_OPTIONS } from '@/constants';
import { parseDecimalInput, parseDecimalInputOrZero } from '@/lib/decimalInput';
import { getErrorMessage } from '@/lib/getErrorMessage';

import { fetchInvoice, updateInvoice } from '@/redux/slices/invoiceSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchAllProjects } from '@/redux/slices/projectSlice';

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
import { Textarea } from '@/components/ui/textarea';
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
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { isValidInvoiceId, resolveInvoiceId } from './shared/invoiceIdentity';
import { canEditInvoice, getInvoiceMonthValue } from './shared/invoicePresentation';

const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };

const normalizeDateInputValue = (value) => {
  const rawValue = String(value ?? '').trim();

  if (!rawValue) {
    return '';
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(rawValue)) {
    return rawValue;
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(rawValue)) {
    return rawValue.slice(0, 10);
  }

  const parsed = new Date(rawValue);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function InvoiceEdit() {
  const { t } = useTranslation(['invoice-form', 'invoice-common']);
  const { invoiceId: routeInvoiceId } = useParams();
  const invoiceId = isValidInvoiceId(routeInvoiceId) ? String(routeInvoiceId).trim() : null;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { currentInvoice: invoice, loading } = useSelector((state) => state.invoice);
  const { allCustomers } = useSelector((state) => state.customer);
  const { allProjects } = useSelector((state) => state.project);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm({
    defaultValues: {
      customer_id: '',
      project_id: '',
      invoice_month: '',
      invoice_date: '',
      invoiced_until: '',
      num_resources: '',
      currency: 'INR',
      gross_revenue: '',
      reimbursement: '0',
      notes: '',
      apply_gst: false,
    },
  });

  const watchedValues = form.watch();
  const selectedProject = allProjects.find((p) => p.id === watchedValues.project_id);

  useEffect(() => {
    dispatch(fetchAllCustomers());
    dispatch(fetchAllProjects());
    if (!invoiceId) {
      navigate('/invoices/list', { replace: true });
      return;
    }
    dispatch(fetchInvoice(invoiceId));
  }, [dispatch, invoiceId, navigate]);

  // Pre-fill form when invoice data is loaded
  useEffect(() => {
    if (invoice) {
      form.reset({
        customer_id: invoice.customer_id,
        project_id: invoice.project_id,
        invoice_month: getInvoiceMonthValue(invoice),
        invoice_date: normalizeDateInputValue(invoice.invoice_date),
        invoiced_until: normalizeDateInputValue(invoice.invoiced_until),
        num_resources: invoice.num_resources != null ? String(invoice.num_resources) : '',
        currency: invoice.currency,
        gross_revenue: invoice.gross_revenue.toString(),
        reimbursement: String(invoice.reimbursement ?? invoice.reimbursement_amount ?? 0),
        notes: invoice.notes || invoice.remarks || '',
        apply_gst: invoice.gst_amount > 0,
      });
    }
  }, [invoice, form, navigate, invoiceId]);

  useEffect(() => {
    if (loading || !invoiceId || !invoice) {
      return;
    }

    const loadedInvoiceId = resolveInvoiceId(invoice);
    if (loadedInvoiceId !== invoiceId) {
      return;
    }

    if (!canEditInvoice(invoice)) {
      navigate(`/invoices/${invoiceId}`, { replace: true });
    }
  }, [invoice, invoiceId, loading, navigate]);

  // Keep project selection valid when customer changes.
  useEffect(() => {
    if (!watchedValues.project_id) return;
    const currentProject = allProjects.find((project) => project.id === watchedValues.project_id);
    if (!currentProject || currentProject.customer_id !== watchedValues.customer_id) {
      form.setValue('project_id', '');
    }
  }, [watchedValues.customer_id, watchedValues.project_id, allProjects, form]);

  // Calculate totals
  const calculateTotals = () => {
    const grossRevenue = parseDecimalInputOrZero(watchedValues.gross_revenue, MONEY_INPUT_OPTIONS);
    const reimbursement = parseDecimalInputOrZero(watchedValues.reimbursement, MONEY_INPUT_OPTIONS);
    const subtotal = grossRevenue + reimbursement;
    const gstAmount = watchedValues.apply_gst ? subtotal * 0.18 : 0;
    const totalAmount = subtotal + gstAmount;

    return {
      grossRevenue,
      reimbursement,
      subtotal,
      gstAmount,
      totalAmount,
    };
  };

  const totals = calculateTotals();

  const onSubmit = async (data) => {
    setIsSubmitting(true);
    try {
      const targetInvoiceId = invoice?.id || invoiceId;
      if (!isValidInvoiceId(targetInvoiceId)) {
        throw new Error(t('edit.errors.invalidId'));
      }

      if (!canEditInvoice(invoice)) {
        navigate(`/invoices/${targetInvoiceId}`, { replace: true });
        return;
      }

      const payload = {
        customer_id: data.customer_id,
        project_id: data.project_id,
        month: data.invoice_month,
        invoice_date: data.invoice_date,
        invoiced_until: data.invoiced_until || null,
        num_resources: data.num_resources ? parseInt(data.num_resources, 10) : null,
        currency: data.currency,
        gross_revenue: parseDecimalInput(data.gross_revenue, MONEY_INPUT_OPTIONS),
        reimbursement_amount: parseDecimalInputOrZero(data.reimbursement, MONEY_INPUT_OPTIONS),
        remarks: data.notes || null,
      };

      await dispatch(updateInvoice({ id: targetInvoiceId, data: payload })).unwrap();
      toast.success(t('edit.success'));
      navigate(`/invoices/${targetInvoiceId}`);
    } catch (err) {
      toast.error(getErrorMessage(err, t('edit.errors.updateFailed')));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!invoiceId) {
    return null;
  }

  if (loading || !invoice) {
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
            onClick={() => navigate(`/invoices/${invoice.id || invoiceId}`)}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t('edit.backToInvoice')}
          </Button>
        </div>
        <h1 className="text-3xl font-semibold text-foreground">
          {t('edit.title', { number: invoice.invoice_number })}
        </h1>
        <p className="text-muted-foreground">{t('edit.subtitle')}</p>
      </header>

      <div className="max-w-3xl">
        <div className="rounded-lg border bg-card p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">{t('edit.basicInfo')}</h2>

                <FormField
                  control={form.control}
                  name="customer_id"
                  rules={{ required: 'Customer is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Customer *</FormLabel>
                      <FormControl>
                        <EntitySearchSelect
                          value={field.value}
                          onValueChange={field.onChange}
                          placeholder="Select customer"
                          searchPlaceholder="Search customer..."
                          emptyText="No customers found"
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
                  rules={{ required: 'Project is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project *</FormLabel>
                      <FormControl>
                        <EntitySearchSelect
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={!watchedValues.customer_id}
                          placeholder="Select project"
                          searchPlaceholder="Search project..."
                          emptyText="No projects found"
                          options={allProjects
                            .filter((project) => project.customer_id === watchedValues.customer_id)
                            .map((project) => ({
                              value: project.id,
                              label: project.name,
                            }))}
                        />
                      </FormControl>
                      <FormDescription>Projects filtered by selected customer</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="invoice_month"
                    rules={{ required: 'Service month is required' }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Service Month *</FormLabel>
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
                    rules={{ required: 'Invoice date is required' }}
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

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="invoiced_until"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Invoiced Until (Optional)</FormLabel>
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
                        const num = parseInt(value, 10);
                        if (!Number.isInteger(num) || num < 0) {
                          return 'No. of resources must be a non-negative integer';
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>No. of Resources (Optional)</FormLabel>
                        <FormControl>
                          <Input {...field} type="number" min="0" step="1" placeholder="0" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes (Optional)</FormLabel>
                      <FormControl>
                        <Textarea {...field} rows={3} placeholder="Additional notes..." />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Financial Details */}
              <div className="space-y-4 pt-4 border-t">
                <h2 className="text-lg font-semibold">Financial Details</h2>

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
                          {INVOICE_CURRENCY_OPTIONS.map((currency) => (
                            <SelectItem key={currency.value} value={currency.value}>
                              {currency.shortLabel}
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
                  name="gross_revenue"
                  rules={{
                    required: 'Gross revenue is required',
                    validate: (value) => {
                      const num = parseDecimalInput(value, MONEY_INPUT_OPTIONS);
                      if (Number.isNaN(num) || num <= 0) {
                        return 'Gross revenue must be a positive number';
                      }
                      return true;
                    },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Gross Revenue *</FormLabel>
                      <FormControl>
                        <Input {...field} type="text" inputMode="decimal" placeholder="0.00" />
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
                        return 'Reimbursement must be a positive number or zero';
                      }
                      return true;
                    },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Reimbursement (Optional)</FormLabel>
                      <FormControl>
                        <Input {...field} type="text" inputMode="decimal" placeholder="0.00" />
                      </FormControl>
                      <FormDescription>Additional reimbursable expenses</FormDescription>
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
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                {/* Calculation Preview */}
                <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                  <h3 className="font-medium">Calculation Preview</h3>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Gross Revenue:</span>
                      <CurrencyDisplay
                        amount={totals.grossRevenue}
                        currency={watchedValues.currency}
                      />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Reimbursement:</span>
                      <CurrencyDisplay
                        amount={totals.reimbursement}
                        currency={watchedValues.currency}
                      />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal:</span>
                      <CurrencyDisplay amount={totals.subtotal} currency={watchedValues.currency} />
                    </div>
                    {watchedValues.apply_gst && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">GST (18%):</span>
                        <CurrencyDisplay
                          amount={totals.gstAmount}
                          currency={watchedValues.currency}
                        />
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t font-medium">
                      <span>Total Amount:</span>
                      <CurrencyDisplay
                        amount={totals.totalAmount}
                        currency={watchedValues.currency}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(`/invoices/${invoice.id}`)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Updating...' : 'Update Invoice'}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </section>
  );
}
