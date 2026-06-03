import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { useSelector } from 'react-redux';

export default function HubProgressBadge({ hubId }) {
  const files = useSelector((s) => s.kHub.fileStatusMap[hubId] || []);
  if (files.length === 0) return null;

  const total = files.length;
  const done = files.filter((f) => f.status === 'completed' || f.status === 'failed').length;
  const hasActive = files.some(
    (f) => f.status === 'processing' || f.status === 'queued_for_extraction'
  );
  const hasFailed = files.some((f) => f.status === 'failed');

  if (!hasActive && done === total && !hasFailed) return null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ml-1.5 shrink-0',
        hasActive
          ? 'bg-yellow-100 text-yellow-700'
          : hasFailed
            ? 'bg-red-100 text-red-700'
            : 'bg-green-100 text-green-700'
      )}
    >
      {hasActive && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
      {done}/{total}
    </span>
  );
}

HubProgressBadge.propTypes = { hubId: PropTypes.string.isRequired };
