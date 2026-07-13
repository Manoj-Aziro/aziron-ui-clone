import { getStatusColor } from '@/services/invoiceApiService';

export function InvoiceStatusBadge({ status }) {
  const colorClass = getStatusColor(status);

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colorClass} text-white`}
    >
      {status?.replace('_', ' ').toUpperCase() || 'UNKNOWN'}
    </span>
  );
}
