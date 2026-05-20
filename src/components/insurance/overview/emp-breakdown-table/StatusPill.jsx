import { cn } from '@/lib/utils';
import { OVERVIEW_STATUS_META } from '../../common/data';
import { getOverviewStatus } from '../../common/utils';

export function StatusPill({ status, enrollmentClosed }) {
  const key = getOverviewStatus(status, enrollmentClosed);
  const meta = OVERVIEW_STATUS_META[key] ?? OVERVIEW_STATUS_META.pending;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-medium',
        meta.classes
      )}
    >
      <span className={cn('size-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  );
}
