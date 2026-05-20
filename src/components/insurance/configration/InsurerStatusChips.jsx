import { CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function InsurerStatusChips({ data }) {
  const expiryDate = new Date(data.expiryDate);
  const expiryOk = expiryDate > new Date();
  const expiryFormatted = expiryDate.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const chips = [
    { id: 'policy', label: 'Policy in force', ok: true },
    {
      id: 'expiry',
      label: expiryOk ? `Renews ${expiryFormatted}` : `Expired ${expiryFormatted}`,
      ok: expiryOk,
    },
    {
      id: 'tpa',
      label: data.tpaName ? `TPA: ${data.tpaName}` : 'No TPA on file',
      ok: !!data.tpaName,
    },
  ];
  return (
    <div className="mt-5 flex flex-wrap gap-3">
      {chips.map(({ id, label, ok }) => (
        <span
          key={id}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border',
            ok
              ? 'bg-success/10 text-success border-success/25'
              : 'bg-warning/10 text-warning border-warning/25'
          )}
        >
          {ok ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />} {label}
        </span>
      ))}
    </div>
  );
}
