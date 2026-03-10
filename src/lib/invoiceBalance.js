const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const roundCurrency = (value) => Math.round(toNumber(value) * 100) / 100;

const mergeById = (embeddedItems = [], fetchedItems = []) => {
  const mergedMap = new Map();

  [...embeddedItems, ...fetchedItems].forEach((item) => {
    if (!item || !item.id) return;
    mergedMap.set(item.id, item);
  });

  return Array.from(mergedMap.values());
};

export const getMergedInvoicePayments = (invoice, payments = []) =>
  mergeById(Array.isArray(invoice?.payments) ? invoice.payments : [], payments);

export const getMergedInvoiceCreditNotes = (invoice, creditNotes = []) =>
  mergeById(Array.isArray(invoice?.credit_notes) ? invoice.credit_notes : [], creditNotes);

export const getInvoiceBalanceSummary = (
  invoice,
  { payments = [], creditNotes = [], paymentRecordsKnown = false } = {}
) => {
  const totalInvoiceAmount = toNumber(invoice?.total_amount ?? invoice?.total_invoice_value);
  const rawOutstandingAmount = Math.max(toNumber(invoice?.outstanding_amount), 0);
  const originalGrossRevenue = toNumber(invoice?.gross_revenue);
  const reimbursementAmount = toNumber(invoice?.reimbursement ?? invoice?.reimbursement_amount);
  const originalGst = toNumber(invoice?.gst_amount);
  const originalSaleValue = originalGrossRevenue + reimbursementAmount;
  const gstRate = originalSaleValue > 0 && originalGst > 0 ? originalGst / originalSaleValue : 0;
  const gstPct = Math.round(gstRate * 100);

  const mergedCreditNotes = getMergedInvoiceCreditNotes(invoice, creditNotes);
  const mergedPayments = getMergedInvoicePayments(invoice, payments);

  const totalCreditedAmount = roundCurrency(
    mergedCreditNotes.reduce((sum, note) => {
      const status = String(note?.status || '').toLowerCase();
      return status === 'cancelled' ? sum : sum + toNumber(note?.amount);
    }, 0)
  );

  const hasCreditNotes = totalCreditedAmount > 0;
  const effectiveGrossRevenue = Math.max(originalGrossRevenue - totalCreditedAmount, 0);
  const effectiveSaleValue = effectiveGrossRevenue + reimbursementAmount;
  const effectiveGst = originalGst > 0 ? roundCurrency(gstRate * effectiveSaleValue) : 0;
  const effectiveTotal = roundCurrency(effectiveSaleValue + effectiveGst);

  const totalReceivedFromPayments = roundCurrency(
    mergedPayments.reduce((sum, payment) => {
      const amount = toNumber(payment?.payment_amount ?? payment?.amount);
      return payment?.is_reversal ? sum - amount : sum + amount;
    }, 0)
  );
  const totalReceived = mergedPayments.length > 0 ? Math.max(totalReceivedFromPayments, 0) : 0;

  const gstCreditAdjustment = hasCreditNotes ? roundCurrency(gstRate * totalCreditedAmount) : 0;
  const outstandingAmount = paymentRecordsKnown
    ? Math.max(effectiveTotal - totalReceived, 0)
    : Math.max(rawOutstandingAmount - gstCreditAdjustment, 0);

  return {
    totalInvoiceAmount,
    rawOutstandingAmount,
    originalGrossRevenue,
    reimbursementAmount,
    originalGst,
    originalSaleValue,
    gstRate,
    gstPct,
    totalCreditedAmount,
    hasCreditNotes,
    effectiveGrossRevenue,
    effectiveSaleValue,
    effectiveGst,
    effectiveTotal,
    totalReceived,
    outstandingAmount,
    mergedPayments,
    mergedCreditNotes,
  };
};
