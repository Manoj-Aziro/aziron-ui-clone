import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { useForm } from 'react-hook-form';
import { FileMinus, Calendar, FileText, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CURRENCY_CONFIG } from '@/constants';
import { toast } from 'sonner';
import { parseDecimalInput } from '@/lib/decimalInput';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { useAuthUser, isArAdmin } from '@/hooks/use-auth';

import {
  createCreditNote,
  updateCreditNote,
  fetchCreditNotesByInvoice,
} from '@/redux/slices/creditNoteSlice';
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CurrencyDisplay } from './CurrencyDisplay';

const getTodayDate = () => new Date().toISOString().split('T')[0];
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };

const getDefaultCreditNoteFormValues = () => ({
  credit_note_number: '',
  credit_date: getTodayDate(),
  amount: '',
  reason: '',
});

const getCreditNoteFormValues = (creditNote) => ({
  credit_note_number: creditNote.credit_note_number || '',
  credit_date: creditNote.credit_date ? creditNote.credit_date.split('T')[0] : getTodayDate(),
  amount: String(creditNote.amount ?? ''),
  reason: creditNote.reason || '',
});

const validateCreditDateForInvoice = (value, invoice) => {
  if (!invoice) return null;

  const creditDate = new Date(value);
  const invoiceDate = new Date(invoice.invoice_date);
  const today = new Date();

  creditDate.setHours(0, 0, 0, 0);
  invoiceDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  if (creditDate < invoiceDate) {
    return 'Credit date cannot be before invoice date';
  }
  if (creditDate > today) {
    return 'Credit date cannot be in the future';
  }

  return null;
};

const validateCreditAmount = (value, maxBaseAmount) => {
  const amount = parseDecimalInput(value, MONEY_INPUT_OPTIONS);

  if (Number.isNaN(amount) || amount <= 0) {
    return 'Amount must be greater than 0';
  }
  if (amount > maxBaseAmount) {
    return `Amount cannot exceed available balance (${maxBaseAmount.toFixed(2)})`;
  }

  return true;
};

const buildCreditNotePayload = ({ data, isEditMode, initialCreditNote }) => ({
  credit_note_number: data.credit_note_number.trim(),
  credit_date: isEditMode ? data.credit_date : `${data.credit_date}T00:00:00Z`,
  amount: parseDecimalInput(data.amount, MONEY_INPUT_OPTIONS),
  reason: isEditMode ? data.reason?.trim() || '' : data.reason?.trim() || null,
  credit_type: isEditMode ? initialCreditNote.credit_type || 'partial' : 'partial',
});

const getCreditNoteDialogLabels = (isEditMode) => {
  if (isEditMode) {
    return {
      balanceLabel: 'Available Balance:',
      remainingLabel: 'Available balance after update:',
      settledMessage: 'This update will fully use the available balance',
    };
  }

  return {
    balanceLabel: 'Current Outstanding:',
    remainingLabel: 'Outstanding after credit note:',
    settledMessage: 'This credit note will fully settle the invoice',
  };
};

const getCreditNoteBalanceMetrics = ({
  currentOutstanding,
  initialCreditNote,
  invoice,
  isEditMode,
}) => {
  const parsedOutstanding = Number(currentOutstanding) || 0;
  const invoiceBase =
    (Number(invoice?.gross_revenue) || 0) + (Number(invoice?.reimbursement_amount) || 0);
  const totalWithGst =
    Number(invoice?.total_amount) ||
    Number(invoice?.total_invoice_value) ||
    invoiceBase + (Number(invoice?.gst_amount) || 0);
  const gstMultiplier = invoiceBase > 0 && totalWithGst > 0 ? totalWithGst / invoiceBase : 1;
  const originalCreditAmount = (Number(initialCreditNote?.amount) || 0) * gstMultiplier;
  const effectiveOutstanding = isEditMode
    ? parsedOutstanding + originalCreditAmount
    : parsedOutstanding;

  return {
    effectiveOutstanding,
    gstMultiplier,
    maxBaseAmount: effectiveOutstanding / gstMultiplier,
  };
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

const getCreditNoteSubmitLabel = (isSubmitting, isEditMode) => {
  if (isSubmitting) {
    return isEditMode ? 'Saving...' : 'Creating...';
  }

  return isEditMode ? 'Save Changes' : 'Create Credit Note';
};

export function CreditNoteCreateDialog({
  invoice,
  currentOutstanding = 0,
  open,
  onOpenChange,
  onSuccess,
  initialCreditNote = null,
}) {
  const dispatch = useDispatch();
  const { t } = useTranslation('common');
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditMode = !!initialCreditNote;
  const { balanceLabel, remainingLabel, settledMessage } = getCreditNoteDialogLabels(isEditMode);
  const { effectiveOutstanding, gstMultiplier, maxBaseAmount } = getCreditNoteBalanceMetrics({
    currentOutstanding,
    initialCreditNote,
    invoice,
    isEditMode,
  });

  const form = useForm({
    mode: 'onChange',
    defaultValues: getDefaultCreditNoteFormValues(),
  });

  useEffect(() => {
    if (!open) return;

    if (isEditMode && initialCreditNote) {
      form.reset(getCreditNoteFormValues(initialCreditNote));
    } else {
      form.reset(getDefaultCreditNoteFormValues());
    }
  }, [form, initialCreditNote, isEditMode, open]);

  const watchedAmount = form.watch('amount');
  const parsedAmount = parseDecimalInput(watchedAmount, MONEY_INPUT_OPTIONS);
  const hasAmountPreview = Number.isFinite(parsedAmount) && parsedAmount > 0;
  // Outstanding reduces by the GST-inclusive equivalent of the base credit note amount.
  const remainingOutstanding =
    effectiveOutstanding - (hasAmountPreview ? parsedAmount * gstMultiplier : 0);

  const validateCreditDate = (value) => validateCreditDateForInvoice(value, invoice) ?? true;

  const validateAmount = (value) => validateCreditAmount(value, maxBaseAmount);

  const onSubmit = async (data) => {
    if (!userIsArAdmin) {
      toast.error(t('messages.unauthorized'));
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = buildCreditNotePayload({ data, isEditMode, initialCreditNote });

      if (isEditMode) {
        await dispatch(updateCreditNote({ id: initialCreditNote.id, data: payload })).unwrap();
        toast.success('Credit note updated successfully');
      } else {
        await dispatch(createCreditNote({ invoiceId: invoice.id, data: payload })).unwrap();
        toast.success('Credit note created successfully');
      }

      await dispatch(fetchInvoice(invoice.id));
      await dispatch(fetchCreditNotesByInvoice(invoice.id));

      onOpenChange(false);

      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          isEditMode ? 'Failed to update credit note' : 'Failed to create credit note'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!invoice) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileMinus className="h-5 w-5" />
            {isEditMode ? 'Edit Credit Note' : 'Create Credit Note'}
          </DialogTitle>
          <DialogDescription>
            Invoice: <span className="font-medium">{invoice.invoice_number}</span>
          </DialogDescription>
        </DialogHeader>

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
            <FormField
              control={form.control}
              name="credit_note_number"
              rules={{
                required: 'Credit note number is required',
                validate: (value) => value.trim().length > 0 || 'Credit note number is required',
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Credit Note Number *
                  </FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="CN-US-2026-001" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="credit_date"
              rules={{
                required: 'Credit note date is required',
                validate: validateCreditDate,
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    Credit Note Date *
                  </FormLabel>
                  <FormControl>
                    <Input {...field} type="date" max={getTodayDate()} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="amount"
              rules={{
                required: 'Credit note amount is required',
                validate: validateAmount,
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <span className="text-sm font-semibold">
                      {CURRENCY_CONFIG[invoice?.currency]?.symbol || '$'}
                    </span>
                    <span>Credit Note Amount *</span>
                  </FormLabel>
                  <FormControl>
                    <Input {...field} type="text" inputMode="decimal" placeholder="0.00" />
                  </FormControl>
                  <FormDescription>
                    Maximum: <CurrencyDisplay amount={maxBaseAmount} currency={invoice.currency} />
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="reason"
              rules={{
                required: 'Reason is required',
                validate: (value) => value.trim().length > 0 || 'Reason is required',
              }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Reason *
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={3}
                      placeholder="Reason for creating this credit note..."
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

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
              <Button type="submit" disabled={isSubmitting || (!isEditMode && maxBaseAmount <= 0)}>
                {getCreditNoteSubmitLabel(isSubmitting, isEditMode)}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

CreditNoteCreateDialog.propTypes = {
  currentOutstanding: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  initialCreditNote: PropTypes.shape({
    amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    credit_date: PropTypes.string,
    credit_note_number: PropTypes.string,
    credit_type: PropTypes.string,
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    reason: PropTypes.string,
  }),
  invoice: PropTypes.shape({
    currency: PropTypes.string,
    gross_revenue: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    gst_amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    invoice_date: PropTypes.string,
    invoice_number: PropTypes.string,
    reimbursement_amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    total_amount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    total_invoice_value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  }),
  onOpenChange: PropTypes.func,
  onSuccess: PropTypes.func,
  open: PropTypes.bool,
};
