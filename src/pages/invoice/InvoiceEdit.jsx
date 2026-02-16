import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';

import {
  fetchInvoice,
  updateInvoice,
} from '@/redux/slices/invoiceSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';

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
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';

export default function InvoiceEdit() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { currentInvoice: invoice, loading } = useSelector((state) => state.invoice);
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm({
    defaultValues: {
      customer_id: '',
      project_id: '',
      invoice_month: '',
      invoice_date: '',
      po_number: '',
      currency: 'INR',
      gross_revenue: '',
      reimbursement: '0',
      apply_gst: false,
    },
  });

  const watchedValues = form.watch();
  const selectedProject = projects.find((p) => p.id === watchedValues.project_id);

  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
    if (id) {
      dispatch(fetchInvoice(id));
    }
  }, [dispatch, id]);

  // Pre-fill form when invoice data is loaded
  useEffect(() => {
    if (invoice) {
      // Check if invoice is draft
      if (invoice.status !== 'draft') {
        toast.error('Only draft invoices can be edited');
        navigate(`/invoice/invoices/${invoice.id}`);
        return;
      }

      form.reset({
        customer_id: invoice.customer_id,
        project_id: invoice.project_id,
        invoice_month: invoice.invoice_month,
        invoice_date: invoice.invoice_date,
        po_number: invoice.po_number || '',
        currency: invoice.currency,
        gross_revenue: invoice.gross_revenue.toString(),
        reimbursement: invoice.reimbursement.toString(),
        apply_gst: invoice.gst_amount > 0,
      });
    }
  }, [invoice, form, navigate]);

  // Calculate totals
  const calculateTotals = () => {
    const grossRevenue = parseFloat(watchedValues.gross_revenue) || 0;
    const reimbursement = parseFloat(watchedValues.reimbursement) || 0;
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
      };

      await dispatch(updateInvoice({ id: invoice.id, data: payload })).unwrap();
      toast.success('Invoice updated successfully');
      navigate(`/invoice/invoices/${invoice.id}`);
    } catch (err) {
      toast.error(err?.message || 'Failed to update invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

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
            onClick={() => navigate(`/invoice/invoices/${invoice.id}`)}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Invoice
          </Button>
        </div>
        <h1 className="text-3xl font-semibold text-foreground">
          Edit Invoice {invoice.invoice_number}
        </h1>
        <p className="text-muted-foreground">
          Update invoice details (only available for draft invoices)
        </p>
      </header>

      <div className="max-w-3xl">
        <div className="rounded-lg border bg-card p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Basic Information</h2>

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

                {/* Calculation Preview */}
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
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal:</span>
                      <CurrencyDisplay amount={totals.subtotal} currency={watchedValues.currency} />
                    </div>
                    {watchedValues.apply_gst && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">GST (18%):</span>
                        <CurrencyDisplay amount={totals.gstAmount} currency={watchedValues.currency} />
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t font-medium">
                      <span>Total Amount:</span>
                      <CurrencyDisplay amount={totals.totalAmount} currency={watchedValues.currency} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(`/invoice/invoices/${invoice.id}`)}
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
