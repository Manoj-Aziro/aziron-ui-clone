import PropTypes from 'prop-types';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function InsurerStatusChips({ data }) {
  const expiryDate = new Date(data.expiry_date);
  const expiryOk = expiryDate > new Date();
  const expiryFormatted = expiryDate.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const isActive = data.is_active;

  const chips = [
    {
      id: 'policy',
      label: isActive ? 'Coverage active' : 'Coverage inactive',
      ok: isActive,
    },
    {
      id: 'expiry',
      label: expiryOk ? `Valid through ${expiryFormatted}` : `Expired ${expiryFormatted}`,
      ok: expiryOk,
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

InsurerStatusChips.propTypes = {
  data: PropTypes.shape({
    expiry_date: PropTypes.string,
    is_active: PropTypes.bool,
  }).isRequired,
};
