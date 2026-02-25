import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Edit,
  Send,
  CheckCircle,
  FileCheck,
  XCircle,
  Trash2,
  DollarSign,
  FileMinus,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  fetchInvoice,
  submitInvoice,
  approveInvoice,
  finalizeInvoice,
  voidInvoice,
  deleteInvoice,
} from '@/redux/slices/invoiceSlice';
import { fetchPayments } from '@/redux/slices/paymentSlice';
import { fetchCreditNotesByInvoice } from '@/redux/slices/creditNoteSlice';
import { fetchCustomers } from '@/redux/slices/customerSlice';
import { fetchProjects } from '@/redux/slices/projectSlice';
import { PaymentRecordDialog } from '@/components/invoice/PaymentRecordDialog';
import { CreditNoteCreateDialog } from '@/components/invoice/CreditNoteCreateDialog';

import { Button } from '@/components/ui/button';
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
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { InvoiceStatusBadge } from '@/components/invoice/InvoiceStatusBadge';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { DateDisplay } from '@/components/invoice/DateDisplay';

export default function InvoiceDetail() {
  const { invoiceId: id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { currentInvoice: invoice, loading } = useSelector((state) => state.invoice);
  const { payments } = useSelector((state) => state.payment);
  const { creditNotes, loading: creditNotesLoading } = useSelector((state) => state.creditNote);
  const { customers } = useSelector((state) => state.customer);
  const { projects } = useSelector((state) => state.project);

  const [activeTab, setActiveTab] = useState('overview');
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [actionType, setActionType] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [creditNoteDialogOpen, setCreditNoteDialogOpen] = useState(false);

  useEffect(() => {
    if (id) {
      dispatch(fetchInvoice(id));
      dispatch(fetchPayments({ invoice_id: id }));
      dispatch(fetchCreditNotesByInvoice(id));
    }
  }, [dispatch, id]);

  // Load customers and projects data
  useEffect(() => {
    dispatch(fetchCustomers());
    dispatch(fetchProjects());
  }, [dispatch]);

  const customer = customers.find((c) => c.id === invoice?.customer_id);
  const project = projects.find((p) => p.id === invoice?.project_id);

  // Get payment allocations for this invoice
  const fetchedInvoicePayments = payments.filter(
    (payment) =>
      payment.invoice_id === invoice?.id ||
      payment.allocations?.some((alloc) => alloc.invoice_id === invoice?.id)
  );

  const embeddedInvoicePayments = Array.isArray(invoice?.payments) ? invoice.payments : [];
  const mergedInvoicePaymentsMap = new Map();

  [...embeddedInvoicePayments, ...fetchedInvoicePayments].forEach((payment) => {
    if (!payment || !payment.id) return;
    mergedInvoicePaymentsMap.set(payment.id, payment);
  });

  const invoicePayments = Array.from(mergedInvoicePaymentsMap.values());

  const fetchedInvoiceCreditNotes = Array.isArray(creditNotes) ? creditNotes : [];
  const embeddedInvoiceCreditNotes = Array.isArray(invoice?.credit_notes)
    ? invoice.credit_notes
    : [];
  const mergedInvoiceCreditNotesMap = new Map();

  [...embeddedInvoiceCreditNotes, ...fetchedInvoiceCreditNotes].forEach((creditNote) => {
    if (!creditNote || !creditNote.id) return;
    mergedInvoiceCreditNotesMap.set(creditNote.id, creditNote);
  });

  const invoiceCreditNotes = Array.from(mergedInvoiceCreditNotesMap.values());

  const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const totalInvoiceAmount = toNumber(invoice?.total_amount ?? invoice?.total_invoice_value);
  const rawOutstandingAmount = Number(invoice?.outstanding_amount);
  const hasApiOutstandingAmount = Number.isFinite(rawOutstandingAmount);
  const apiOutstandingAmount = hasApiOutstandingAmount ? rawOutstandingAmount : 0;
  const totalCreditedAmount = invoiceCreditNotes.reduce((sum, note) => {
    const status = String(note.status || '').toLowerCase();
    const amount = toNumber(note.amount);

    if (status === 'rejected') {
      return sum;
    }
    return sum + amount;
  }, 0);
  const totalReceivedFromPayments = invoicePayments.reduce((sum, payment) => {
    const amount = toNumber(payment.payment_amount ?? payment.amount);
    return payment.is_reversal ? sum - amount : sum + amount;
  }, 0);
  const totalReceived =
    invoicePayments.length > 0
      ? Math.max(totalReceivedFromPayments, 0)
      : hasApiOutstandingAmount
        ? Math.max(totalInvoiceAmount - apiOutstandingAmount - totalCreditedAmount, 0)
        : 0;
  const outstandingFromTransactions = Math.max(
    totalInvoiceAmount - totalReceived - totalCreditedAmount,
    0
  );
  const outstandingAmount = hasApiOutstandingAmount
    ? Math.max(apiOutstandingAmount, 0)
    : outstandingFromTransactions;

  const handleAction = (type) => {
    setActionType(type);
    setActionDialogOpen(true);
  };

  const handleConfirmAction = async () => {
    setIsProcessing(true);
    try {
      let action;
      let successMessage;

      switch (actionType) {
        case 'submit':
          action = submitInvoice(invoice.id);
          successMessage = 'Invoice submitted for approval';
          break;
        case 'approve':
          action = approveInvoice(invoice.id);
          successMessage = 'Invoice approved successfully';
          break;
        case 'finalize':
          action = finalizeInvoice(invoice.id);
          successMessage = 'Invoice finalized successfully';
          break;
        case 'void':
          action = voidInvoice(invoice.id);
          successMessage = 'Invoice voided successfully';
          break;
        case 'delete':
          action = deleteInvoice(invoice.id);
          successMessage = 'Invoice deleted successfully';
          break;
        default:
          throw new Error('Unknown action type');
      }

      await dispatch(action).unwrap();
      toast.success(successMessage);
      setActionDialogOpen(false);

      if (actionType === 'delete') {
        navigate('/invoices/list');
      } else {
        dispatch(fetchInvoice(id));
      }
    } catch (err) {
      toast.error(err?.message || `Failed to ${actionType} invoice`);
    } finally {
      setIsProcessing(false);
    }
  };

  const getActionDialogContent = () => {
    switch (actionType) {
      case 'submit':
        return {
          title: 'Submit Invoice',
          description:
            'Are you sure you want to submit this invoice for approval? Once submitted, you cannot edit it.',
          confirmText: 'Submit',
          variant: 'default',
        };
      case 'approve':
        return {
          title: 'Approve Invoice',
          description:
            'Are you sure you want to approve this invoice? It will move to the finalization stage.',
          confirmText: 'Approve',
          variant: 'default',
        };
      case 'finalize':
        return {
          title: 'Finalize Invoice',
          description:
            'Are you sure you want to finalize this invoice? It will be ready for payment processing.',
          confirmText: 'Finalize',
          variant: 'default',
        };
      case 'void':
        return {
          title: 'Void Invoice',
          description: 'Are you sure you want to void this invoice? This action cannot be undone.',
          confirmText: 'Void',
          variant: 'destructive',
        };
      case 'delete':
        return {
          title: 'Delete Invoice',
          description:
            'Are you sure you want to delete this invoice? This action cannot be undone.',
          confirmText: 'Delete',
          variant: 'destructive',
        };
      default:
        return {};
    }
  };

  const canEdit = invoice?.status === 'draft';
  const canSubmit = invoice?.status === 'draft';
  const canApprove = invoice?.status === 'submitted';
  const canFinalize = invoice?.status === 'approved';
  const canVoid = ['draft', 'submitted', 'approved'].includes(invoice?.status);
  const canDelete = invoice?.status === 'draft';
  const canCreateCreditNote =
    outstandingAmount > 0 && ['finalized', 'paid'].includes(invoice?.status);

  const getCreditNoteStatusClass = (status) => {
    const normalizedStatus = String(status || '').toLowerCase();

    switch (normalizedStatus) {
      case 'approved':
        return 'bg-green-100 text-green-800';
      case 'rejected':
        return 'bg-red-100 text-red-800';
      case 'draft':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-slate-100 text-slate-700';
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

  const dialogContent = getActionDialogContent();

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/invoices/list')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Invoices
          </Button>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-foreground">
              Invoice {invoice.invoice_number}
            </h1>
            <p className="text-muted-foreground mt-1">
              {customer?.name} • {project?.name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <InvoiceStatusBadge status={invoice.status} />

            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
              >
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Button>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2">
          {canSubmit && (
            <Button onClick={() => handleAction('submit')}>
              <Send className="h-4 w-4 mr-2" />
              Submit for Approval
            </Button>
          )}

          {canApprove && (
            <Button onClick={() => handleAction('approve')}>
              <CheckCircle className="h-4 w-4 mr-2" />
              Approve
            </Button>
          )}

          {canFinalize && (
            <Button onClick={() => handleAction('finalize')}>
              <FileCheck className="h-4 w-4 mr-2" />
              Finalize
            </Button>
          )}

          {canVoid && (
            <Button
              variant="outline"
              onClick={() => handleAction('void')}
              className="text-orange-500 hover:text-orange-600"
            >
              <XCircle className="h-4 w-4 mr-2" />
              Void Invoice
            </Button>
          )}

          {canDelete && (
            <Button
              variant="outline"
              onClick={() => handleAction('delete')}
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          )}

          {canCreateCreditNote && (
            <Button variant="outline" onClick={() => setCreditNoteDialogOpen(true)}>
              <FileMinus className="h-4 w-4 mr-2" />
              Create Credit Note
            </Button>
          )}

          {/* Record Payment Button - Show if invoice has outstanding balance */}
          {canCreateCreditNote && (
            <Button
              onClick={() => setPaymentDialogOpen(true)}
              className="bg-green-600 hover:bg-green-700"
            >
              <DollarSign className="h-4 w-4 mr-2" />
              Record Payment
            </Button>
          )}
        </div>
      </header>

      {/* Payment Recording Dialog */}
      <PaymentRecordDialog
        invoice={invoice}
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        onSuccess={() => {
          dispatch(fetchInvoice(id));
          dispatch(fetchPayments({ invoice_id: id }));
        }}
      />

      <CreditNoteCreateDialog
        invoice={invoice}
        currentOutstanding={outstandingAmount}
        open={creditNoteDialogOpen}
        onOpenChange={setCreditNoteDialogOpen}
      />

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="payments">
            Payments {invoicePayments.length > 0 && `(${invoicePayments.length})`}
          </TabsTrigger>
          <TabsTrigger value="credit-notes">
            Credit Notes {invoiceCreditNotes.length > 0 && `(${invoiceCreditNotes.length})`}
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Basic Information */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Basic Information</h2>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Invoice Number</span>
                  <p className="font-medium">{invoice.invoice_number}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Customer</span>
                  <p className="font-medium">{customer?.name || 'Unknown'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Project</span>
                  <p className="font-medium">{project?.name || 'Unknown'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Division</span>
                  <p className="font-medium">{project?.division || '-'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Team</span>
                  <p className="font-medium">{project?.team || '-'}</p>
                </div>
              </div>
            </div>

            {/* Date Information */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Date Information</h2>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-muted-foreground">Invoice Month</span>
                  <p className="font-medium">{invoice.invoice_month || invoice.month || '-'}</p>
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
                {invoice.remarks && (
                  <div>
                    <span className="text-muted-foreground">Remarks</span>
                    <p className="font-medium whitespace-pre-wrap">{invoice.remarks}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Financial Details */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Financial Details</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Currency</span>
                  <span className="font-medium">{invoice.currency}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gross Revenue</span>
                  <CurrencyDisplay amount={invoice.gross_revenue} currency={invoice.currency} />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reimbursement</span>
                  <CurrencyDisplay
                    amount={invoice.reimbursement ?? invoice.reimbursement_amount}
                    currency={invoice.currency}
                  />
                </div>
                {invoice.gst_amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GST (18%)</span>
                    <CurrencyDisplay amount={invoice.gst_amount} currency={invoice.currency} />
                  </div>
                )}
                <div className="flex justify-between pt-3 border-t font-medium">
                  <span>Total Amount</span>
                  <CurrencyDisplay amount={invoice.total_amount} currency={invoice.currency} />
                </div>
              </div>
            </div>

            {/* Payment Status */}
            <div className="rounded-lg border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Payment Status</h2>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Amount</span>
                  <CurrencyDisplay amount={totalInvoiceAmount} currency={invoice.currency} />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <CurrencyDisplay amount={totalReceived} currency={invoice.currency} />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Credit Notes Applied</span>
                  <CurrencyDisplay amount={totalCreditedAmount} currency={invoice.currency} />
                </div>
                <div className="flex justify-between pt-3 border-t font-medium text-base">
                  <span>Outstanding</span>
                  <CurrencyDisplay amount={outstandingAmount} currency={invoice.currency} />
                </div>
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
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground">Total Invoice Value</span>
                  <p className="text-2xl font-semibold mt-1">
                    <CurrencyDisplay amount={totalInvoiceAmount} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Total Received</span>
                  <p className="text-2xl font-semibold text-green-600 mt-1">
                    <CurrencyDisplay amount={totalReceived} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Total Credited</span>
                  <p className="text-2xl font-semibold text-blue-600 mt-1">
                    <CurrencyDisplay amount={totalCreditedAmount} currency={invoice.currency} />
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
                {canCreateCreditNote && (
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
                  {canCreateCreditNote && (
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
                      <TableHead>Remarks</TableHead>
                      <TableHead>Status</TableHead>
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
                          {payment.remarks || '-'}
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground">Invoice Amount</span>
                  <p className="text-2xl font-semibold mt-1">
                    <CurrencyDisplay amount={totalInvoiceAmount} currency={invoice.currency} />
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Total Credited</span>
                  <p className="text-2xl font-semibold text-blue-600 mt-1">
                    <CurrencyDisplay amount={totalCreditedAmount} currency={invoice.currency} />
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

            <div className="rounded-lg border bg-card">
              <div className="p-4 border-b flex items-center justify-between">
                <h3 className="text-lg font-semibold">Credit Notes</h3>
                {canCreateCreditNote && (
                  <Button size="sm" variant="outline" onClick={() => setCreditNoteDialogOpen(true)}>
                    <FileMinus className="h-4 w-4 mr-2" />
                    Create Credit Note
                  </Button>
                )}
              </div>

              {creditNotesLoading ? (
                <div className="p-8">
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : invoiceCreditNotes.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-muted-foreground mb-4">No credit notes created yet</p>
                  {canCreateCreditNote && (
                    <Button variant="outline" onClick={() => setCreditNoteDialogOpen(true)}>
                      <FileMinus className="h-4 w-4 mr-2" />
                      Create First Credit Note
                    </Button>
                  )}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Credit Note #</TableHead>
                      <TableHead>Credit Date</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoiceCreditNotes.map((creditNote) => (
                      <TableRow key={creditNote.id}>
                        <TableCell className="font-medium">
                          {creditNote.credit_note_number || '-'}
                        </TableCell>
                        <TableCell>
                          <DateDisplay date={creditNote.credit_date} />
                        </TableCell>
                        <TableCell className="font-medium">
                          <CurrencyDisplay amount={creditNote.amount} currency={invoice.currency} />
                        </TableCell>
                        <TableCell className="capitalize">
                          {creditNote.credit_type || 'partial'}
                        </TableCell>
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
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Action Confirmation Dialog */}
      <ConfirmDialog
        open={actionDialogOpen}
        onOpenChange={setActionDialogOpen}
        onConfirm={handleConfirmAction}
        title={dialogContent.title}
        description={dialogContent.description}
        confirmText={isProcessing ? 'Processing...' : dialogContent.confirmText}
        variant={dialogContent.variant}
        disabled={isProcessing}
      />
    </section>
  );
}
