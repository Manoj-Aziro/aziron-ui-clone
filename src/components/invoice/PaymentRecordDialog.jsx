import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { useForm } from 'react-hook-form';
import { DollarSign, Calendar, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { parseDecimalInput } from '@/lib/decimalInput';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { useAuthUser, isArAdmin } from '@/hooks/use-auth';

import { recordPayment, updatePayment } from '@/redux/slices/paymentSlice';
import { fetchInvoice } from '@/redux/slices/invoiceSlice';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CurrencyDisplay } from './CurrencyDisplay';

const DEFAULT_PAYMENT_METHOD = 'Wire Transfer';
const PAYMENT_METHODS = ['Wire Transfer', 'Check', 'ACH', 'Credit Card', 'Cash'];
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };

const stripGroupingSeparators = (value) => String(value ?? '').replaceAll(',', '');

const formatWesternIntegerGrouping = (value) =>
  value ? value.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '';

const formatIndianIntegerGrouping = (value) => {
  if (!value) return '';

  const lastThreeDigits = value.slice(-3);
  const remainingDigits = value.slice(0, -3);

  if (!remainingDigits) {
    return lastThreeDigits;
  }

  return `${remainingDigits.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThreeDigits}`;
};

const sanitizeMoneyInput = (value, currency = 'USD') => {
  const normalizedValue = String(value).replace(/[^\d.]/g, '');

  const firstDecimalIndex = normalizedValue.indexOf('.');
  const withSingleDecimal =
    firstDecimalIndex === -1
      ? normalizedValue
      : `${normalizedValue.slice(0, firstDecimalIndex + 1)}${normalizedValue
          .slice(firstDecimalIndex + 1)
          .replaceAll('.', '')}`;

  if (!withSingleDecimal) {
    return '';
  }

  const [integerPart, fractionalPart = ''] = withSingleDecimal.split('.');
  const safeIntegerPart = integerPart || (withSingleDecimal.startsWith('.') ? '0' : '');
  const formattedIntegerPart =
    String(currency || '').toUpperCase() === 'INR'
      ? formatIndianIntegerGrouping(safeIntegerPart)
      : formatWesternIntegerGrouping(safeIntegerPart);

  if (!withSingleDecimal.includes('.')) {
    return formattedIntegerPart;
  }

  return `${formattedIntegerPart}.${fractionalPart.slice(0, MONEY_INPUT_OPTIONS.maxFractionDigits)}`;
};

const parseMoneyInput = (value) =>
  parseDecimalInput(stripGroupingSeparators(value), MONEY_INPUT_OPTIONS);

const getDefaultPaymentFormValues = () => ({
  payment_date: new Date().toISOString().split('T')[0],
  payment_amount: '',
  payment_method: DEFAULT_PAYMENT_METHOD,
  reference_number: '',
  notes: '',
});

const buildPaymentFormValues = (initialPayment) => ({
  payment_date: initialPayment.payment_date
    ? initialPayment.payment_date.split('T')[0]
    : new Date().toISOString().split('T')[0],
  payment_amount: String(initialPayment.payment_amount ?? ''),
  payment_method: initialPayment.payment_method || DEFAULT_PAYMENT_METHOD,
  reference_number: initialPayment.reference_number || '',
  notes: initialPayment.remarks || '',
});

const validatePaymentDateForInvoice = (value, invoice) => {
  if (!invoice) return null;

  const paymentDate = new Date(value);
  const invoiceDate = new Date(invoice.invoice_date);
  const today = new Date();

  paymentDate.setHours(0, 0, 0, 0);
  invoiceDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  if (paymentDate < invoiceDate) {
    return 'Payment date cannot be before invoice date';
  }
  if (paymentDate > today) {
    return 'Payment date cannot be in the future';
  }
  return null;
};

const validatePaymentAmountForBalance = (value, invoice, effectiveOutstanding) => {
  if (!invoice) return true;

  const amount = parseMoneyInput(value);
  if (Number.isNaN(amount) || amount <= 0) {
    return 'Amount must be greater than 0';
  }
  if (amount > effectiveOutstanding) {
    return `Amount cannot exceed available balance (${effectiveOutstanding.toFixed(2)})`;
  }
  return true;
};

const buildPaymentPayload = ({ data, invoice, isEditMode }) => {
  const invoiceFields = isEditMode
    ? {}
    : {
        invoice_id: invoice.id,
        customer_id: invoice.customer_id,
      };

  return {
    ...invoiceFields,
    payment_date: data.payment_date,
    payment_amount: parseMoneyInput(data.payment_amount),
    payment_method: data.payment_method,
    reference_number: isEditMode ? data.reference_number || '' : data.reference_number || null,
    remarks: isEditMode ? data.notes || '' : data.notes || null,
  };
};

const getPaymentDialogLabels = (isEditMode) => {
  if (isEditMode) {
    return {
      balanceLabel: 'Available Balance:',
      remainingLabel: 'Remaining Available Balance:',
      settledMessage: 'This update will fully use the available balance',
    };
  }

  return {
    balanceLabel: 'Current Outstanding:',
    remainingLabel: 'Remaining Outstanding:',
    settledMessage: 'This payment will fully settle the invoice',
  };
};

const getEffectiveOutstanding = (invoice, initialPayment, isEditMode) => {
  const outstandingAmount = invoice?.outstanding_amount || 0;
  if (isEditMode) {
    return outstandingAmount + (initialPayment?.payment_amount || 0);
  }

  return outstandingAmount;
};

const getBalancePreviewClassName = (remainingOutstanding) => {
  if (remainingOutstanding < 0) return 'border-destructive bg-destructive/10';
  if (remainingOutstanding === 0) return 'border-green-500 bg-green-50';
  return '';
};

const getBalanceAmountClassName = (remainingOutstanding) => {
  if (remainingOutstanding < 0) return 'text-destructive';
  if (remainingOutstanding === 0) return 'text-green-600';
  return '';
};

const getPaymentSubmitLabel = (isSubmitting, isEditMode) => {
  if (isSubmitting) {
    return isEditMode ? 'Saving...' : 'Recording...';
  }

  return isEditMode ? 'Save Changes' : 'Record Payment';
};

export function PaymentRecordDialog({
  invoice,
  open,
  onOpenChange,
  onSuccess,
  initialPayment = null,
}) {
  const dispatch = useDispatch();
  const { t } = useTranslation('common');
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditMode = !!initialPayment;
  const { balanceLabel, remainingLabel, settledMessage } = getPaymentDialogLabels(isEditMode);

  const form = useForm({
    mode: 'onChange',
    defaultValues: getDefaultPaymentFormValues(),
  });

  // Populate form from initialPayment in edit mode
  useEffect(() => {
    if (open && isEditMode && initialPayment) {
      form.reset(buildPaymentFormValues(initialPayment));
    } else if (open && !isEditMode) {
      form.reset(getDefaultPaymentFormValues());
    }
  }, [form, initialPayment, isEditMode, open]);

  // In edit mode, outstanding includes the original payment amount (since we're replacing it)
  const effectiveOutstanding = getEffectiveOutstanding(invoice, initialPayment, isEditMode);

  const watchedAmount = form.watch('payment_amount');
  const parsedAmount = parseMoneyInput(watchedAmount);
  const hasAmountPreview = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const remainingOutstanding = effectiveOutstanding - (hasAmountPreview ? parsedAmount : 0);

  // Validation: Payment date cannot be before invoice date
  const validatePaymentDate = (value) => validatePaymentDateForInvoice(value, invoice) ?? true;

  // Validation: Amount must be positive and not exceed outstanding
  const validateAmount = (value) =>
    validatePaymentAmountForBalance(value, invoice, effectiveOutstanding);

  const onSubmit = async (data) => {
    if (!userIsArAdmin) {
      toast.error(t('messages.unauthorized'));
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = buildPaymentPayload({ data, invoice, isEditMode });

      if (isEditMode) {
        await dispatch(updatePayment({ id: initialPayment.id, data: payload })).unwrap();
        toast.success('Payment updated successfully');
      } else {
        await dispatch(recordPayment(payload)).unwrap();
        toast.success('Payment recorded successfully');
      }

      // Refresh invoice data
      await dispatch(fetchInvoice(invoice.id));

      form.reset(getDefaultPaymentFormValues());
      onOpenChange(false);

      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      toast.error(
        getErrorMessage(err, isEditMode ? 'Failed to update payment' : 'Failed to record payment')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!invoice) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            {isEditMode ? 'Edit Payment' : 'Record Payment'}
          </DialogTitle>
          <DialogDescription>
            Invoice: <span className="font-medium">{invoice.invoice_number}</span>
          </DialogDescription>
        </DialogHeader>

        {/* Outstanding Balance Info */}
        <div className="rounded-lg border bg-muted/50 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{balanceLabel}</span>
            <span className="text-lg font-semibold">
              <CurrencyDisplay amount={effectiveOutstanding} currency={invoice.currency} />
            </span>
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Payment Date */}
            <FormField
              control={form.control}
              name="payment_date"
              rules={{
                required: 'Payment date is required',
                validate: validatePaymentDate,
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Payment Date *
                  </FormLabel>
                  <FormControl>
                    <Input {...field} type="date" max={new Date().toISOString().split('T')[0]} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Payment Amount */}
            <FormField
              control={form.control}
              name="payment_amount"
              rules={{
                required: 'Payment amount is required',
                validate: validateAmount,
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Amount *
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      onChange={(event) =>
                        field.onChange(sanitizeMoneyInput(event.target.value, invoice?.currency))
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    Maximum:{' '}
                    <CurrencyDisplay amount={effectiveOutstanding} currency={invoice.currency} />
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Payment Method */}
            <FormField
              control={form.control}
              name="payment_method"
              rules={{ required: 'Payment method is required' }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payment Method *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select payment method" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PAYMENT_METHODS.map((method) => (
                        <SelectItem key={method} value={method}>
                          {method}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Reference Number */}
            <FormField
              control={form.control}
              name="reference_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reference Number</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. TXN-12345" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Additional notes about this payment..."
                      rows={3}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Remaining Outstanding Preview */}
            {hasAmountPreview && (
              <Alert className={getBalancePreviewClassName(remainingOutstanding)}>
                <AlertCircle
                  className={`h-4 w-4 ${remainingOutstanding < 0 ? 'text-destructive' : ''}`}
                />
                <AlertDescription>
                  <div className="flex items-center justify-between">
                    <span>{remainingLabel}</span>
                    <span
                      className={`font-semibold ${getBalanceAmountClassName(remainingOutstanding)}`}
                    >
                      <CurrencyDisplay amount={remainingOutstanding} currency={invoice.currency} />
                    </span>
                  </div>
                  {remainingOutstanding < 0 && (
                    <p className="mt-1 text-xs text-destructive">
                      Amount exceeds the outstanding balance
                    </p>
                  )}
                  {remainingOutstanding === 0 && (
                    <p className="mt-1 text-xs text-green-600">{settledMessage}</p>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {getPaymentSubmitLabel(isSubmitting, isEditMode)}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

PaymentRecordDialog.propTypes = {
  initialPayment: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    payment_amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    payment_date: PropTypes.string,
    payment_method: PropTypes.string,
    reference_number: PropTypes.string,
    remarks: PropTypes.string,
  }),
  invoice: PropTypes.shape({
    currency: PropTypes.string,
    customer_id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    invoice_date: PropTypes.string,
    invoice_number: PropTypes.string,
    outstanding_amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  }),
  onOpenChange: PropTypes.func,
  onSuccess: PropTypes.func,
  open: PropTypes.bool,
};
