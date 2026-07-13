import { formatDate } from '@/services/invoiceApiService';

export function DateDisplay({ date }) {
  return <span>{formatDate(date)}</span>;
}
