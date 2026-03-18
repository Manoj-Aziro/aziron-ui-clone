import PropTypes from 'prop-types';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Chip({ user, onRemove, className }) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 bg-black dark:bg-white text-white dark:text-black  rounded-full px-3 py-1 text-xs font-medium transition-colors',
        className
      )}
    >
      <span className="truncate max-w-[150px]">{user.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(user.id)}
          className="flex-shrink-0 rounded-full p-0.5 hover:bg-black/10 transition-colors"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

Chip.propTypes = {
  user: PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
  }).isRequired,
  onRemove: PropTypes.func,
  className: PropTypes.string,
};
