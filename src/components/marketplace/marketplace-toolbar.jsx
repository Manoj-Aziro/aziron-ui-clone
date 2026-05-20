import { LayoutGrid, Workflow, Bot } from 'lucide-react';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

const MODE_OPTIONS = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'agent', label: 'Agents', icon: Bot },
  { id: 'flows', label: 'Flows', icon: Workflow },
];

export function MarketplaceToolbar({ mode, onModeChange }) {
  return (
    <div className="flex flex-col gap-3 border-b border-border bg-background py-3">
      <div className="flex flex-wrap items-center gap-2">
        {MODE_OPTIONS.map(({ id, label, icon: Icon }) => {
          const active = mode === id;

          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => onModeChange(id)}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

MarketplaceToolbar.propTypes = {
  mode: PropTypes.oneOf(['all', 'agent', 'flows']).isRequired,
  onModeChange: PropTypes.func.isRequired,
};
