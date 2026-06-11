import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { FILE_STATUS_LABELS } from './const';

export default function StatusBadge({ status }) {
  const { label, cls } = FILE_STATUS_LABELS[status] || FILE_STATUS_LABELS.uploaded;
  return (
    <span className={cn('px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap', cls)}>
      {label}
    </span>
  );
}

StatusBadge.propTypes = { status: PropTypes.string };
