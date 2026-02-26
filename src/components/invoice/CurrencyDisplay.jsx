import { formatCurrency } from '@/services/invoiceApiService';

export function CurrencyDisplay({ amount, currency = 'INR' }) {
  return <span className="font-medium">{formatCurrency(amount, currency)}</span>;
}
