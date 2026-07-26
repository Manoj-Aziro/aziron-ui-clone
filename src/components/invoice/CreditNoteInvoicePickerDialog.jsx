import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';

export function CreditNoteInvoicePickerDialog({
  invoiceOptions,
  invoices,
  open,
  selectedInvoice,
  setSelectedInvoice,
  onContinue,
  onOpenChange,
  t,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('create.selectInvoiceTitle')}</DialogTitle>
          <DialogDescription>{t('create.selectInvoiceDescription')}</DialogDescription>
        </DialogHeader>
        <EntitySearchSelect
          value={selectedInvoice?.id || ''}
          onValueChange={(value) =>
            setSelectedInvoice(
              invoices.find((invoice) => String(invoice.id) === String(value)) || null
            )
          }
          options={invoiceOptions}
          placeholder={t('filters.selectInvoice')}
          searchPlaceholder={t('filters.searchInvoice')}
          emptyText={t('filters.noInvoices')}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('actions.close')}
          </Button>
          <Button disabled={!selectedInvoice} onClick={onContinue}>
            {t('create.continue')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
