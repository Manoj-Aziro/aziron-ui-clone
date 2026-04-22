import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Card } from '../ui/card';
import { cn } from '@/lib/utils';
import { Check, PencilLine, Plus, X } from 'lucide-react';
import { Button } from '../ui/button';
import PropTypes from 'prop-types';

// Modular Components
export function TileCard({ tile, isSelected, onOpenDialog, onDeleteConfiguration }) {
  const isVaultsTile = tile.type === 'vaults';
  const label = tile.display_name || formatLabel(tile.category_name);
  const itemCount = tile.item_count;
  const itemLabel = isVaultsTile
    ? itemCount === 1
      ? 'vault'
      : 'vaults'
    : itemCount === 1
      ? 'tool'
      : 'tools';

  return (
    <Card
      data-testid={`tool-tile-card-${tile.category_name}`}
      className={cn(
        'relative flex items-center gap-4 overflow-hidden border border-border/60 bg-card/60 p-4 transition focus-within:ring-2 focus-within:ring-ring',
        isSelected && 'border-emerald-500/60 bg-emerald-500/5'
      )}
    >
      {isSelected && (
        <span className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-br-xl bg-emerald-500 text-white shadow-sm">
          <Check className="h-2 w-2" />
        </span>
      )}
      <div className="flex flex-1 items-center gap-3 pl-2 sm:pl-4">
        <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-background/60">
          {renderCategoryIcon(tile)}
        </div>
        <div className="flex flex-col">
          <span className="text-base font-semibold text-foreground">{label}</span>
          <span className="text-sm text-muted-foreground">
            {itemCount} {itemLabel}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {isSelected && !isVaultsTile && (
          <>
            <Button
              data-testid={`edit-tile-${tile.category_name}`}
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onOpenDialog(tile, 'edit')}
              aria-label={`Edit ${label}`}
            >
              <PencilLine className="h-4 w-4" />
            </Button>

            <Button
              data-testid={`remove-tile-${tile.category_name}`}
              type="button"
              variant="ghost"
              size="icon"
              className="text-destructive hover:text-destructive"
              onClick={onDeleteConfiguration}
              aria-label={`Remove ${label}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        )}
        {(!isSelected || isVaultsTile) && (
          <Button
            data-testid={`configure-tile-${tile.category_name}`}
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => onOpenDialog(tile, isVaultsTile ? 'select' : 'create')}
            aria-label={isVaultsTile ? `Select ${label}` : `Configure ${label}`}
          >
            <Plus className="h-5 w-5" />
          </Button>
        )}
      </div>
    </Card>
  );
}

TileCard.propTypes = {
  tile: PropTypes.shape({
    type: PropTypes.string,
    category_name: PropTypes.string.isRequired,
    display_name: PropTypes.string,
    item_count: PropTypes.number,
    icon_base64: PropTypes.string,
    tools: PropTypes.array,
  }).isRequired,
  isSelected: PropTypes.bool,
  onOpenDialog: PropTypes.func.isRequired,
  onDeleteConfiguration: PropTypes.func,
};

TileCard.defaultProps = {
  isSelected: false,
  onDeleteConfiguration: undefined,
};

function renderCategoryIcon(category) {
  if (category?.icon_base64) {
    return (
      <img
        alt={`${category.category_name} icon`}
        src={category.icon_base64}
        className="h-11 w-11 rounded-lg object-cover"
      />
    );
  }

  const fallback = (category.display_name || category.category_name || '?')
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted font-semibold text-foreground">
      {fallback}
    </div>
  );
}
