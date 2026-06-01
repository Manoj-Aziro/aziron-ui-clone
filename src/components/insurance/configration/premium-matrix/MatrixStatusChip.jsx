import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { getPremiumMatrixStatus } from './utils';

export default function MatrixStatusChip({ matrix }) {
  const { ok, error } = getPremiumMatrixStatus(matrix);
  if (ok) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-success/10 text-success border border-success/25">
        <CheckCircle2 size={10} aria-hidden /> Complete
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-destructive/10 text-destructive border border-destructive/25 max-w-[12rem] truncate"
      title={error ?? undefined}
    >
      <AlertCircle size={10} aria-hidden /> Needs attention
    </span>
  );
}
