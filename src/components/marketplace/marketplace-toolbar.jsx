import { LayoutGrid, Bot, Sparkles } from 'lucide-react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { cn } from '@/lib/utils';

export function MarketplaceToolbar({ mode, onModeChange }) {
  const { t } = useTranslation('marketplace');

  const modeOptions = [
    { id: 'all', label: t('toolbar.all'), icon: LayoutGrid },
    { id: 'agent', label: t('toolbar.agents'), icon: Bot },
    { id: 'flows', label: t('toolbar.flows'), icon: FlowTileIcon },
    { id: 'skills', label: t('toolbar.skills'), icon: Sparkles },
  ];

  return (
    <div className="flex flex-col gap-3 border-b border-border bg-background py-3">
      <div className="flex flex-wrap items-center gap-2">
        {modeOptions.map(({ id, label, icon: Icon }) => {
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
  mode: PropTypes.oneOf(['all', 'agent', 'flows', 'skills']).isRequired,
  onModeChange: PropTypes.func.isRequired,
};
