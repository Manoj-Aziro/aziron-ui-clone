import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, DollarSign, Edit, FileMinus, Lock, LockOpen, Pencil } from 'lucide-react';
import { toast } from 'sonner';

import { useAuthUser, isArAdmin } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { fetchInvoice, lockInvoice, unlockInvoice } from '@/redux/slices/invoiceSlice';
import { fetchPayments } from '@/redux/slices/paymentSlice';
import { fetchCreditNotesByInvoice, deleteCreditNote } from '@/redux/slices/creditNoteSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchAllProjects } from '@/redux/slices/projectSlice';
import { PaymentRecordDialog } from '@/components/invoice/PaymentRecordDialog';
import { CreditNoteCreateDialog } from '@/components/invoice/CreditNoteCreateDialog';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { isValidInvoiceId, resolveInvoiceId } from './shared/invoiceIdentity';
import {
  canEditInvoice,
  getInvoiceBillingBook,
  getInvoiceMonthLabel,
  getInvoiceTeamName,
} from './shared/invoicePresentation';

const roundCurrencyAmount = (value) => Math.round(value * 100) / 100;
const hasValue = (value) => value !== null && value !== undefined;

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const mergeRecordsById = (...recordGroups) => {
  const mergedRecordsMap = new Map();
  recordGroups.flat().forEach((record) => {
    if (!record?.id) return;
    mergedRecordsMap.set(record.id, record);
  });
  return Array.from(mergedRecordsMap.values());
};

const calculateCreditNoteTotals = (invoiceCreditNotes) =>
  invoiceCreditNotes.reduce((sum, note) => {
    const status = String(note.status || '').toLowerCase();
    return status === 'cancelled' ? sum : sum + toNumber(note.amount);
  }, 0);

const calculatePaymentTotal = (invoicePayments) =>
  invoicePayments.reduce((sum, payment) => {
    const amount = toNumber(payment.payment_amount ?? payment.amount);
    return payment.is_reversal ? sum - amount : sum + amount;
  }, 0);

const getInvoicePayments = ({ invoice, payments }) => {
  const fetchedInvoicePayments = payments.filter(
    (payment) =>
      payment.invoice_id === invoice?.id ||
      payment.allocations?.some((alloc) => alloc.invoice_id === invoice?.id)
  );
  const embeddedInvoicePayments = Array.isArray(invoice?.payments) ? invoice.payments : [];

  return mergeRecordsById(embeddedInvoicePayments, fetchedInvoicePayments);
};

const getInvoiceCreditNotes = ({ creditNotes, invoice }) => {
  const fetchedInvoiceCreditNotes = Array.isArray(creditNotes) ? creditNotes : [];
  const embeddedInvoiceCreditNotes = Array.isArray(invoice?.credit_notes)
    ? invoice.credit_notes
    : [];

  return mergeRecordsById(embeddedInvoiceCreditNotes, fetchedInvoiceCreditNotes);
};

const getSettledAmountFromInvoice = ({ backendOutstandingAmount, invoice, totalInvoiceAmount }) => {
  if (invoice?.received_amount === null || invoice?.received_amount === undefined) {
    return Math.max(totalInvoiceAmount - backendOutstandingAmount, 0);
  }

  return toNumber(invoice.received_amount);
};

const calculateInvoiceFinancialSummary = ({ invoice, invoiceCreditNotes, invoicePayments }) => {
  const totalInvoiceAmount = toNumber(invoice?.total_amount ?? invoice?.total_invoice_value);
  const originalGrossRevenue = toNumber(invoice?.gross_revenue);
  const reimbursementAmount = toNumber(invoice?.reimbursement ?? invoice?.reimbursement_amount);
  const originalGst = toNumber(invoice?.gst_amount);
  const originalSaleValue = originalGrossRevenue + reimbursementAmount;
  const gstRate = originalSaleValue > 0 && originalGst > 0 ? originalGst / originalSaleValue : 0;
  const gstPct = Math.round(gstRate * 100);
  const gstMultiplier =
    originalSaleValue > 0 && totalInvoiceAmount > 0 ? totalInvoiceAmount / originalSaleValue : 1;
  const totalCreditedAmount = calculateCreditNoteTotals(invoiceCreditNotes);
  const hasCreditNotes = totalCreditedAmount > 0;
  const backendOutstandingAmount = toNumber(invoice?.outstanding_amount ?? invoice?.outstanding);
  const settledAmountFromInvoice = getSettledAmountFromInvoice({
    backendOutstandingAmount,
    invoice,
    totalInvoiceAmount,
  });
  const totalReceivedFromPayments = calculatePaymentTotal(invoicePayments);
  const totalReceived = invoicePayments.length > 0 ? Math.max(totalReceivedFromPayments, 0) : 0;
  const creditAdjustmentFromSettlement = Math.max(settledAmountFromInvoice - totalReceived, 0);
  const creditAdjustmentFromRate = hasCreditNotes
    ? roundCurrencyAmount(totalCreditedAmount * gstMultiplier)
    : 0;
  const totalCreditImpact =
    hasCreditNotes && creditAdjustmentFromSettlement > 0
      ? roundCurrencyAmount(creditAdjustmentFromSettlement)
      : creditAdjustmentFromRate;
  const creditGstImpact = Math.max(roundCurrencyAmount(totalCreditImpact - totalCreditedAmount), 0);
  const revisedGrossRevenue = Math.max(originalGrossRevenue - totalCreditedAmount, 0);
  const revisedTaxableValue = Math.max(originalSaleValue - totalCreditedAmount, 0);
  const revisedGst = Math.max(roundCurrencyAmount(originalGst - creditGstImpact), 0);
  const revisedInvoiceTotal = Math.max(
    roundCurrencyAmount(totalInvoiceAmount - totalCreditImpact),
    0
  );
  const hasBackendOutstandingAmount =
    hasValue(invoice?.outstanding_amount) || hasValue(invoice?.outstanding);
  const outstandingAmount = hasBackendOutstandingAmount
    ? backendOutstandingAmount
    : Math.max(revisedInvoiceTotal - totalReceived, 0);

  return {
    creditGstImpact,
    gstMultiplier,
    gstPct,
    hasCreditNotes,
    outstandingAmount,
    originalGrossRevenue,
    originalGst,
    originalSaleValue,
    reimbursementAmount,
    revisedGrossRevenue,
    revisedGst,
    revisedInvoiceTotal,
    revisedTaxableValue,
    totalCreditedAmount,
    totalCreditImpact,
    totalInvoiceAmount,
    totalReceived,
  };
};

const buildLockActionPayload = ({ invoiceNumber, isUnlockDialog, trimmedLockReason }) =>
  isUnlockDialog
    ? {
        invoice_number: invoiceNumber,
        reason: trimmedLockReason,
        unlock_reason: trimmedLockReason,
      }
    : {
        invoice_number: invoiceNumber,
        reason: trimmedLockReason,
        lock_reason: trimmedLockReason,
      };

const getCreditNoteFinancials = ({ creditNote, gstMultiplier }) => {
  const normalizedStatus = String(creditNote?.status || '').toLowerCase();
  const isCancelled = normalizedStatus === 'cancelled';
  const baseAmount = toNumber(creditNote?.amount);
  const totalImpact = isCancelled ? 0 : roundCurrencyAmount(baseAmount * gstMultiplier);
  const gstImpact = isCancelled ? 0 : Math.max(roundCurrencyAmount(totalImpact - baseAmount), 0);

  return {
    baseAmount,
    gstImpact,
    totalImpact,
  };
};

const getCreditNoteStatusClass = (status) => {
  const normalizedStatus = String(status || '').toLowerCase();

  switch (normalizedStatus) {
    case 'approved':
      return 'bg-green-100 text-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-800';
    case 'draft':
      return 'bg-yellow-100 text-yellow-800';
    default:
      return 'bg-slate-100 text-slate-700';
  }
};

const renderCreditNoteEditButton = ({ creditNote, setEditingCreditNote }) => {
  if (creditNote.status === 'cancelled') {
    return null;
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7"
      onClick={() => setEditingCreditNote(creditNote)}
      title="Edit credit note"
    >
      <Pencil className="h-3.5 w-3.5" />
    </Button>
  );
};

const renderCreditNotesTable = ({
  currency,
  gstMultiplier,
  invoiceCreditNotes,
  setEditingCreditNote,
  userIsArAdmin,
}) => (
  <Table>
    <TableHeader>
      <TableRow>
        <TableHead>Credit Note #</TableHead>
        <TableHead>Credit Date</TableHead>
        <TableHead>Base Amount</TableHead>
        <TableHead>GST Reversal</TableHead>
        <TableHead>Total Impact</TableHead>
        <TableHead>Type</TableHead>
        <TableHead>Reason</TableHead>
        <TableHead>Status</TableHead>
        {userIsArAdmin && <TableHead />}
      </TableRow>
    </TableHeader>
    <TableBody>
      {invoiceCreditNotes.map((creditNote) => {
        const noteFinancials = getCreditNoteFinancials({ creditNote, gstMultiplier });

        return (
          <TableRow key={creditNote.id}>
            <TableCell className="font-medium">{creditNote.credit_note_number || '-'}</TableCell>
            <TableCell>
              <DateDisplay date={creditNote.credit_date} />
            </TableCell>
            <TableCell className="font-medium">
              <CurrencyDisplay amount={noteFinancials.baseAmount} currency={currency} />
            </TableCell>
            <TableCell className="font-medium">
              <CurrencyDisplay amount={noteFinancials.gstImpact} currency={currency} />
            </TableCell>
            <TableCell className="font-medium">
              <CurrencyDisplay amount={noteFinancials.totalImpact} currency={currency} />
            </TableCell>
            <TableCell className="capitalize">{creditNote.credit_type || 'partial'}</TableCell>
            <TableCell className="text-muted-foreground max-w-xs truncate">
              {creditNote.reason || '-'}
            </TableCell>
            <TableCell>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getCreditNoteStatusClass(
                  creditNote.status
                )}`}
              >
                {creditNote.status || 'draft'}
              </span>
            </TableCell>
            {userIsArAdmin && (
              <TableCell>
                <div className="flex items-center gap-1">
                  {renderCreditNoteEditButton({ creditNote, setEditingCreditNote })}
                </div>
              </TableCell>
            )}
          </TableRow>
        );
      })}
    </TableBody>
  </Table>
);

const renderCreditNotesBody = ({
  canCreateCreditNote,
  creditNotesLoading,
  currency,
  gstMultiplier,
  invoiceCreditNotes,
  onCreateCreditNote,
  setEditingCreditNote,
  userIsArAdmin,
}) => {
  if (creditNotesLoading) {
    return (
      <div className="p-8">
        <Skeleton className="h-8 w-full" />
      </div>
    );
  }

  if (invoiceCreditNotes.length === 0) {
    return (
      <div className="p-12 text-center">
        <p className="text-muted-foreground mb-4">No credit notes created yet</p>
        {canCreateCreditNote && userIsArAdmin && (
          <Button variant="outline" onClick={onCreateCreditNote}>
            <FileMinus className="h-4 w-4 mr-2" />
            Create First Credit Note
          </Button>
        )}
      </div>
    );
  }

  return renderCreditNotesTable({
    currency,
    gstMultiplier,
    invoiceCreditNotes,
    setEditingCreditNote,
    userIsArAdmin,
  });
};

export default function InvoiceDetail() {
  const { t } = useTranslation(['invoice-detail', 'invoice-common']);
  const { invoiceId: routeInvoiceId } = useParams();
  const id = isValidInvoiceId(routeInvoiceId) ? String(routeInvoiceId).trim() : null;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const { currentInvoice: invoice } = useSelector((state) => state.invoice);
  const { payments } = useSelector((state) => state.payment);
  const { creditNotes, loading: creditNotesLoading } = useSelector((state) => state.creditNote);
  const { allCustomers } = useSelector((state) => state.customer);
  const { allProjects } = useSelector((state) => state.project);

  const [activeTab, setActiveTab] = useState('overview');
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [creditNoteDialogOpen, setCreditNoteDialogOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [editingCreditNote, setEditingCreditNote] = useState(null);
  const [deletingCreditNote, setDeletingCreditNote] = useState(null);
  const [deleteCreditNoteLoading, setDeleteCreditNoteLoading] = useState(false);
  const [lockDialogOpen, setLockDialogOpen] = useState(false);
  const [lockDialogMode, setLockDialogMode] = useState('lock');
  const [lockReason, setLockReason] = useState('');
  const [lockSubmitting, setLockSubmitting] = useState(false);

  useEffect(() => {
    if (!id) {
      navigate('/invoices/list', { replace: true });
      return;
    }

    dispatch(fetchInvoice(id));
    dispatch(fetchPayments({ invoice_id: id }));
    dispatch(fetchCreditNotesByInvoice(id));
  }, [dispatch, id, navigate]);

  // Load customers and projects data
  useEffect(() => {
    if (!allCustomers?.length) {
      dispatch(fetchAllCustomers());
    }
    if (!allProjects?.length) {
      dispatch(fetchAllProjects());
    }
  }, [dispatch, allCustomers, allProjects]);

  const customer =
    allCustomers.find((c) => c.id === invoice?.customer_id) ?? invoice?.customer ?? null;
  const project = allProjects.find((p) => p.id === invoice?.project_id) ?? invoice?.project ?? null;
  const billingBook = getInvoiceBillingBook(invoice, allCustomers);
  const teamName = getInvoiceTeamName(invoice, allCustomers);

  const invoicePayments = getInvoicePayments({ invoice, payments });
  const invoiceCreditNotes = getInvoiceCreditNotes({ creditNotes, invoice });
  const {
    creditGstImpact,
    gstMultiplier,
    gstPct,
    hasCreditNotes,
    outstandingAmount,
    originalGrossRevenue,
    originalGst,
    originalSaleValue,
    reimbursementAmount,
    revisedGrossRevenue,
    revisedGst,
    revisedInvoiceTotal,
    revisedTaxableValue,
    totalCreditedAmount,
    totalCreditImpact,
    totalInvoiceAmount,
    totalReceived,
  } = calculateInvoiceFinancialSummary({ invoice, invoiceCreditNotes, invoicePayments });

  const canEdit = canEditInvoice(invoice);
  const normalizedInvoiceStatus = String(invoice?.status || '').toLowerCase();
  const isVoided = normalizedInvoiceStatus === 'void' || normalizedInvoiceStatus === 'voided';
  const canCreateCreditNote = outstandingAmount > 0 && !isVoided;
  const trimmedLockReason = lockReason.trim();
  const isUnlockDialog = lockDialogMode === 'unlock';
  const dialogTranslationKey = isUnlockDialog ? 'detail.unlock' : 'detail.lock';

  const showUnauthorizedMessage = () => {
    toast.error(t('messages.unauthorized'));
  };

  const openLockDialog = (mode) => {
    if (!userIsArAdmin) {
      showUnauthorizedMessage();
      return;
    }
    setLockDialogMode(mode);
    setLockDialogOpen(true);
  };

  const handleLockDialogChange = (open) => {
    setLockDialogOpen(open);
    if (!open) {
      setLockReason('');
      setLockSubmitting(false);
      setLockDialogMode('lock');
    }
  };

  const handleInvoiceLockStateSubmit = async (event) => {
    event.preventDefault();
    if (!userIsArAdmin) {
      showUnauthorizedMessage();
      return;
    }
    if (!invoice?.id || !trimmedLockReason) return;

    setLockSubmitting(true);
    try {
      const action = isUnlockDialog ? unlockInvoice : lockInvoice;
      const actionPayload = buildLockActionPayload({
        invoiceNumber: invoice.invoice_number,
        isUnlockDialog,
        trimmedLockReason,
      });

      await dispatch(
        action({
          id: invoice.id,
          data: actionPayload,
        })
      ).unwrap();

      toast.success(t(`${dialogTranslationKey}.success`));
      handleLockDialogChange(false);
      await dispatch(fetchInvoice(id));
    } catch (err) {
      toast.error(getErrorMessage(err, t(`${dialogTranslationKey}.error`)));
      setLockSubmitting(false);
    }
  };

  const handleDeleteCreditNote = async () => {
    if (!userIsArAdmin) {
      showUnauthorizedMessage();
      return;
    }
    if (!deletingCreditNote) return;
    setDeleteCreditNoteLoading(true);
    try {
      await dispatch(deleteCreditNote(deletingCreditNote.id)).unwrap();
      setDeletingCreditNote(null);
      dispatch(fetchInvoice(id));
    } catch (err) {
      toast.error(getErrorMessage(err, t('detail.creditNotes.cancelError')));
    } finally {
      setDeleteCreditNoteLoading(false);
    }
  };

  if (!id) {
    return null;
  }

  const hasRouteInvoiceData = resolveInvoiceId(invoice) === id;

  if (!hasRouteInvoiceData) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-96 w-full" />
      </section>
    );
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/invoices/list')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t('detail.backToList')}
          </Button>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-foreground">
              {t('detail.title', { number: invoice.invoice_number })}
            </h1>
            <p className="text-muted-foreground mt-1">
              {customer?.name || t('invoice-common:common.unknown')} •{' '}
              {project?.name || t('invoice-common:common.unknown')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <InvoiceStatusBadge status={invoice.status} />

            {userIsArAdmin && invoicePayments.length === 0 && invoiceCreditNotes.length === 0 && (
              <>
                {canEdit && (
                  <Button
                    onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
                    variant="outline"
                    size="sm"
                  >
                    <Edit className="h-4 w-4" />
                    {t('detail.editButton')}
                  </Button>
                )}

                {canEdit ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('detail.lock.button')}
                    title={t('detail.lock.button')}
                    onClick={() => openLockDialog('lock')}
                  >
                    <LockOpen className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('detail.unlock.button')}
                    title={t('detail.unlock.button')}
                    onClick={() => openLockDialog('unlock')}
                    disabled={lockSubmitting}
                  >
                    <Lock className="h-4 w-4" />
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Action Buttons — visible to AR Admin only */}
        <div className="flex flex-wrap gap-2">
          {canCreateCreditNote && userIsArAdmin && (
            <Button variant="outline" onClick={() => setCreditNoteDialogOpen(true)}>
              <FileMinus className="h-4 w-4 mr-2" />
              {t('detail.creditNotes.createButton')}
            </Button>
          )}

          {/* Record Payment Button - Show if invoice has outstanding balance */}
          {canCreateCreditNote && userIsArAdmin && (
            <Button
              onClick={() => setPaymentDialogOpen(true)}
              className="bg-green-600 hover:bg-green-700"
            >
              <DollarSign className="h-4 w-4 mr-2" />
              {t('detail.payments.recordButton')}
            </Button>
          )}
        </div>
      </header>

      {/* Invoice Lock/Unlock Dialog */}
      <Dialog open={lockDialogOpen} onOpenChange={handleLockDialogChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t(`${dialogTranslationKey}.title`)}</DialogTitle>
            <DialogDescription>{t(`${dialogTranslationKey}.description`)}</DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleInvoiceLockStateSubmit}>
            <div className="space-y-2">
              <Label htmlFor="invoice-lock-number">
                {t(`${dialogTranslationKey}.invoiceNumberLabel`)}
              </Label>
              <Input
                id="invoice-lock-number"
                value={invoice?.invoice_number ?? ''}
                readOnly
                aria-readonly="true"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invoice-lock-reason">
                {t(`${dialogTranslationKey}.reasonLabel`)}
              </Label>
              <Textarea
                id="invoice-lock-reason"
                value={lockReason}
                onChange={(event) => setLockReason(event.target.value)}
                placeholder={t(`${dialogTranslationKey}.reasonPlaceholder`)}
                disabled={lockSubmitting}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleLockDialogChange(false)}
                disabled={lockSubmitting}
              >
                {t(`${dialogTranslationKey}.cancel`)}
              </Button>
              <Button type="submit" disabled={!trimmedLockReason || lockSubmitting}>
                {isUnlockDialog ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {lockSubmitting
                  ? t(`${dialogTranslationKey}.submitting`)
                  : t(`${dialogTranslationKey}.confirm`)}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <PaymentRecordDialog
        invoice={invoice}
        open={paymentDialogOpen || !!editingPayment}
        onOpenChange={(v) => {
          setPaymentDialogOpen(v);
          if (!v) setEditingPayment(null);
        }}
        initialPayment={editingPayment}
        onSuccess={() => {
          dispatch(fetchInvoice(id));
          dispatch(fetchPayments({ invoice_id: id }));
        }}
      />

      <CreditNoteCreateDialog
        invoice={invoice}
        currentOutstanding={outstandingAmount}
        open={creditNoteDialogOpen || !!editingCreditNote}
        onOpenChange={(v) => {
          setCreditNoteDialogOpen(v);
          if (!v) setEditingCreditNote(null);
        }}
        initialCreditNote={editingCreditNote}
      />

      {/* Cancel Credit Note Confirmation */}
      <ConfirmDialog
        open={!!deletingCreditNote}
        onClose={() => setDeletingCreditNote(null)}
        onConfirm={handleDeleteCreditNote}
        title={t('detail.creditNotes.cancelTitle')}
        description={t('detail.creditNotes.cancelDescription', {
          number: deletingCreditNote?.credit_note_number ?? '',
        })}
        confirmText={t('detail.creditNotes.cancelConfirm')}
        loading={deleteCreditNoteLoading}
      />

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">{t('detail.tabs.overview')}</TabsTrigger>
          <TabsTrigger value="payments">
            {t('detail.tabs.payments')}{' '}
            {invoicePayments.length > 0 && `(${invoicePayments.length})`}
          </TabsTrigger>
          <TabsTrigger value="credit-notes">
            {t('detail.tabs.creditNotes')}{' '}
            {invoiceCreditNotes.length > 0 && `(${invoiceCreditNotes.length})`}
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Basic Information */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">{t('detail.overview.basicInfo.title')}</h2>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-muted-foreground">
                    {t('detail.overview.basicInfo.invoiceNumber')}
                  </span>
                  <p className="font-medium">{invoice.invoice_number}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('detail.overview.basicInfo.customer')}
                  </span>
                  <p className="font-medium">
                    {customer?.name || t('invoice-common:common.unknown')}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('detail.overview.basicInfo.project')}
                  </span>
                  <p className="font-medium">
                    {project?.name || t('invoice-common:common.unknown')}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('detail.overview.basicInfo.billingBook')}
                  </span>
                  <p className="font-medium">{billingBook}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('detail.overview.basicInfo.team')}
                  </span>
                  <p className="font-medium">{teamName}</p>
                </div>
              </div>
            </div>

            {/* Date Information */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">{t('detail.overview.dateInfo.title')}</h2>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Service Month</span>
                  <p className="font-medium">{getInvoiceMonthLabel(invoice)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Invoice Date</span>
                  <p className="font-medium">
                    <DateDisplay date={invoice.invoice_date} />
                  </p>
                </div>
                {invoice.invoiced_until && (
                  <div>
                    <span className="text-muted-foreground">Invoiced Until</span>
                    <p className="font-medium">
                      <DateDisplay date={invoice.invoiced_until} />
                    </p>
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground">Due Date</span>
                  <p className="font-medium">
                    <DateDisplay date={invoice.due_date} />
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Credit Period</span>
                  <p className="font-medium">{invoice.credit_period_days} days</p>
                </div>
                {invoice.po_number && (
                  <div>
                    <span className="text-muted-foreground">PO Number</span>
                    <p className="font-medium">{invoice.po_number}</p>
                  </div>
                )}
                {invoice.num_resources != null && (
                  <div>
                    <span className="text-muted-foreground">No. of Resources</span>
                    <p className="font-medium">{invoice.num_resources}</p>
                  </div>
                )}
                {invoice.tp_data && (
                  <div>
                    <span className="text-muted-foreground">TP Data</span>
                    <p className="font-medium">{invoice.tp_data}</p>
                  </div>
                )}
                {(invoice.notes || invoice.remarks) && (
                  <div>
                    <span className="text-muted-foreground">Notes</span>
                    <p className="font-medium whitespace-pre-wrap">
                      {invoice.notes || invoice.remarks}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Financial Details */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Financial Details</h2>
              <div className="space-y-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Currency</span>
                  <span className="font-medium">{invoice.currency}</span>
                </div>

                <div className="rounded-md border bg-muted/30 p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Original Invoice
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gross Revenue</span>
                    <CurrencyDisplay amount={originalGrossRevenue} currency={invoice.currency} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reimbursement</span>
                    <CurrencyDisplay amount={reimbursementAmount} currency={invoice.currency} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal Before GST</span>
                    <CurrencyDisplay amount={originalSaleValue} currency={invoice.currency} />
                  </div>
                  {originalGst > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">GST ({gstPct}%)</span>
                      <CurrencyDisplay amount={originalGst} currency={invoice.currency} />
                    </div>
                  )}
                  <div className="flex justify-between pt-3 border-t font-semibold">
                    <span>Original Invoice Total</span>
                    <CurrencyDisplay amount={totalInvoiceAmount} currency={invoice.currency} />
                  </div>
                </div>

                {hasCreditNotes && (
                  <div className="rounded-md border border-amber-200 bg-amber-50/60 p-4 space-y-3 dark:border-amber-500/30 dark:bg-amber-950/40 dark:shadow-[inset_0_0_0_1px_rgba(251,191,36,0.2)]">
                    <div className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                      Credit Note Impact
                    </div>
                    <div className="flex justify-between text-amber-800 dark:text-amber-100">
                      <span>Credit Note Base Amount</span>
                      <span>
                        -
                        <CurrencyDisplay amount={totalCreditedAmount} currency={invoice.currency} />
                      </span>
                    </div>
                    {creditGstImpact > 0 && (
                      <div className="flex justify-between text-amber-800 dark:text-amber-100">
                        <span>GST Reversal on Credit Notes</span>
                        <span>
                          -<CurrencyDisplay amount={creditGstImpact} currency={invoice.currency} />
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground dark:text-slate-300">
                        Revised Gross Revenue
                      </span>
                      <CurrencyDisplay amount={revisedGrossRevenue} currency={invoice.currency} />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground dark:text-slate-300">
                        Revised Subtotal Before GST
                      </span>
                      <CurrencyDisplay amount={revisedTaxableValue} currency={invoice.currency} />
                    </div>
                    {originalGst > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground dark:text-slate-300">
                          Revised GST ({gstPct}%)
                        </span>
                        <CurrencyDisplay amount={revisedGst} currency={invoice.currency} />
                      </div>
                    )}
                    <div className="flex justify-between pt-3 border-t border-amber-200 font-semibold dark:border-amber-500/30">
                      <span>Revised Invoice Total</span>
                      <CurrencyDisplay amount={revisedInvoiceTotal} currency={invoice.currency} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Payment Status */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Payment Status</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Original Invoice Total</span>
                  <CurrencyDisplay amount={totalInvoiceAmount} currency={invoice.currency} />
                </div>
                {hasCreditNotes && (
                  <div className="flex justify-between text-amber-700">
                    <span>Credit Notes Applied (Base)</span>
                    <span>
                      −<CurrencyDisplay amount={totalCreditedAmount} currency={invoice.currency} />
                    </span>
                  </div>
                )}
                {hasCreditNotes && (
                  <div className="flex justify-between text-amber-700">
                    <span>GST Reversal on Credit Notes</span>
                    <span>
                      −<CurrencyDisplay amount={creditGstImpact} currency={invoice.currency} />
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {hasCreditNotes ? 'Net Collectible After Credits' : 'Invoice Amount Due'}
                  </span>
                  <CurrencyDisplay
                    amount={hasCreditNotes ? revisedInvoiceTotal : totalInvoiceAmount}
                    currency={invoice.currency}
                  />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Payments Received</span>
                  <CurrencyDisplay amount={totalReceived} currency={invoice.currency} />
                </div>
                <div className="flex justify-between pt-3 border-t font-medium text-base">
                  <span>Outstanding</span>
                  <CurrencyDisplay amount={outstandingAmount} currency={invoice.currency} />
                </div>
                {(invoicePayments.length > 0 || invoiceCreditNotes.length > 0) && (
                  <p className="text-xs text-muted-foreground pt-2">
                    {invoicePayments.length} payment record{invoicePayments.length === 1 ? '' : 's'}{' '}
                    and {invoiceCreditNotes.length} credit note
                    {invoiceCreditNotes.length === 1 ? '' : 's'} linked to this invoice.
                  </p>
                )}
                {invoice.status === 'paid' && (
                  <div className="pt-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500 text-white">
                      Fully Paid
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Payments Tab */}
        <TabsContent value="payments">
          <div className="space-y-4">
            {/* Payment Summary Card */}
            <div className="rounded-lg border bg-card p-6">
              <h3 className="text-lg font-semibold mb-4">Payment Summary</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div>
                  <span className="text-sm text-muted-foreground">Original Invoice Total</span>
                  <p className="text-2xl font-semibold mt-1">
                    <CurrencyDisplay amount={totalInvoiceAmount} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Payments Received</span>
                  <p className="text-2xl font-semibold text-green-600 mt-1">
                    <CurrencyDisplay amount={totalReceived} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Credit Note Impact</span>
                  <p className="text-2xl font-semibold text-blue-600 mt-1">
                    <CurrencyDisplay amount={totalCreditImpact} currency={invoice.currency} />
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Base {invoice.currency} {totalCreditedAmount.toFixed(2)}
                    {creditGstImpact > 0
                      ? ` + GST ${invoice.currency} ${creditGstImpact.toFixed(2)}`
                      : ''}
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Outstanding</span>
                  <p className="text-2xl font-semibold text-orange-600 mt-1">
                    <CurrencyDisplay amount={outstandingAmount} currency={invoice.currency} />
                  </p>
                </div>
              </div>
            </div>

            {/* Payment History Table */}
            <div className="rounded-lg border bg-card">
              <div className="p-4 border-b flex items-center justify-between">
                <h3 className="text-lg font-semibold">Payment History</h3>
                {canCreateCreditNote && userIsArAdmin && (
                  <Button
                    size="sm"
                    onClick={() => setPaymentDialogOpen(true)}
                    className="bg-green-600 hover:bg-green-700"
                  >
                    <DollarSign className="h-4 w-4 mr-2" />
                    Record Payment
                  </Button>
                )}
              </div>

              {invoicePayments.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-muted-foreground mb-4">No payments recorded yet</p>
                  {canCreateCreditNote && userIsArAdmin && (
                    <Button variant="outline" onClick={() => setPaymentDialogOpen(true)}>
                      <DollarSign className="h-4 w-4 mr-2" />
                      Record First Payment
                    </Button>
                  )}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Recorded By</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead>Status</TableHead>
                      {userIsArAdmin && <TableHead />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoicePayments.map((payment) => (
                      <TableRow
                        key={payment.id}
                        className={payment.is_reversal ? 'line-through text-red-500' : ''}
                      >
                        <TableCell>
                          <DateDisplay date={payment.payment_date} />
                        </TableCell>
                        <TableCell className="font-medium">
                          <CurrencyDisplay
                            amount={payment.payment_amount}
                            currency={payment.currency || invoice.currency}
                          />
                          {payment.is_reversal && <span className="ml-2 text-xs">(Reversed)</span>}
                        </TableCell>
                        <TableCell>
                          <span className="text-muted-foreground">{payment.payment_method}</span>
                        </TableCell>
                        <TableCell>{payment.reference_number || '-'}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {payment.recorded_by || '-'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                          {payment.notes || payment.remarks || '-'}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              payment.is_reversal
                                ? 'bg-red-100 text-red-800'
                                : 'bg-green-100 text-green-800'
                            }`}
                          >
                            {payment.is_reversal ? 'Reversed' : 'Received'}
                          </span>
                        </TableCell>
                        {userIsArAdmin && (
                          <TableCell>
                            {!payment.is_reversal && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => setEditingPayment(payment)}
                                title="Edit payment"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Credit Notes Tab */}
        <TabsContent value="credit-notes">
          <div className="space-y-4">
            <div className="rounded-lg border bg-card p-6">
              <h3 className="text-lg font-semibold mb-4">Credit Note Summary</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div>
                  <span className="text-sm text-muted-foreground">Credit Note Base Total</span>
                  <p className="text-2xl font-semibold mt-1">
                    <CurrencyDisplay amount={totalCreditedAmount} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">GST Reversal</span>
                  <p className="text-2xl font-semibold text-blue-600 mt-1">
                    <CurrencyDisplay amount={creditGstImpact} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Total Invoice Reduction</span>
                  <p className="text-2xl font-semibold mt-1">
                    <CurrencyDisplay amount={totalCreditImpact} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Revised Invoice Total</span>
                  <p className="text-2xl font-semibold text-orange-600 mt-1">
                    <CurrencyDisplay amount={revisedInvoiceTotal} currency={invoice.currency} />
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg border bg-card">
              <div className="p-4 border-b flex items-center justify-between">
                <h3 className="text-lg font-semibold">Credit Notes</h3>
                {canCreateCreditNote && userIsArAdmin && (
                  <Button size="sm" variant="outline" onClick={() => setCreditNoteDialogOpen(true)}>
                    <FileMinus className="h-4 w-4 mr-2" />
                    Create Credit Note
                  </Button>
                )}
              </div>

              {renderCreditNotesBody({
                canCreateCreditNote,
                creditNotesLoading,
                currency: invoice.currency,
                gstMultiplier,
                invoiceCreditNotes,
                onCreateCreditNote: () => setCreditNoteDialogOpen(true),
                setEditingCreditNote,
                userIsArAdmin,
              })}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
