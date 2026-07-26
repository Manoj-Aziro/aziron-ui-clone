import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { InvoiceFilterCard } from '@/components/invoice/InvoiceFilterCard';

export function CreditNotesFilters({
  allCustomers,
  filters,
  invoiceOptions,
  projectOptions,
  setFilter,
  visible,
  onApplyFilters,
  onClearFilters,
  t,
}) {
  const customerOptions = [
    { value: '', label: t('filters.allCustomers') },
    ...allCustomers.map((customer) => ({
      value: customer.id,
      label: customer.name,
    })),
  ];

  return (
    <InvoiceFilterCard
      visible={visible}
      actions={
        <>
          <Button onClick={onApplyFilters}>{t('actions.applyFilters')}</Button>
          <Button variant="outline" onClick={onClearFilters}>
            <X className="mr-2 h-4 w-4" />
            {t('actions.clearFilters')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-2">
          <label className="text-sm font-medium">{t('filters.customer')}</label>
          <EntitySearchSelect
            value={filters.customer_id}
            onValueChange={(value) => setFilter('customer_id', value)}
            options={customerOptions}
            placeholder={t('filters.allCustomers')}
            searchPlaceholder={t('filters.searchCustomer')}
            emptyText={t('filters.noCustomers')}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">{t('filters.project')}</label>
          <EntitySearchSelect
            value={filters.project_id}
            onValueChange={(value) => setFilter('project_id', value)}
            options={projectOptions}
            placeholder={t('filters.allProjects')}
            searchPlaceholder={t('filters.searchProject')}
            emptyText={t('filters.noProjects')}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">{t('filters.invoice')}</label>
          <EntitySearchSelect
            value={filters.invoice_id}
            onValueChange={(value) => setFilter('invoice_id', value)}
            options={[{ value: '', label: t('filters.allInvoices') }, ...invoiceOptions]}
            placeholder={t('filters.allInvoices')}
            searchPlaceholder={t('filters.searchInvoice')}
            emptyText={t('filters.noInvoices')}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">{t('filters.type')}</label>
          <Select
            value={filters.credit_type}
            onValueChange={(value) => setFilter('credit_type', value)}
          >
            <SelectTrigger>
              <SelectValue placeholder={t('filters.allTypes')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">{t('filters.allTypes')}</SelectItem>
              <SelectItem value="partial">{t('filters.partial')}</SelectItem>
              <SelectItem value="full">{t('filters.full')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </InvoiceFilterCard>
  );
}
