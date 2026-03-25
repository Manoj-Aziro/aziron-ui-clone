import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Card } from '../ui/card';
import { cn } from '@/lib/utils';
import { Check, MoveRight, PencilLine, Plus, Trash2, X } from 'lucide-react';
import { Button } from '../ui/button';
import PropTypes from 'prop-types';
import { delToolsCat } from '@/redux/slices/createAgentSlice';
import { useDispatch } from 'react-redux';

// Modular Components
export function TileCard({ tile, isSelected, onOpenDialog }) {
  const dispatch = useDispatch();
  const isVaultsTile = tile.type === 'vaults';
  const label = tile.display_name || formatLabel(tile.category_name);
  const itemCount = tile.item_count;
  const itemLabel = isVaultsTile
    ? itemCount === 1
      ? 'available vault'
      : 'available vaults'
    : itemCount === 1
      ? 'available tool'
      : 'available tools';

  return (
    <Card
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
          <span className="text-base font-medium text-secondary-foreground">{label}</span>
          <span className="text-sm text-muted-foreground">
            {itemCount} {itemLabel}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {isSelected && !isVaultsTile && (
          <>
            <Button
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
              type="button"
              variant="destructive"
              size="icon"
              onClick={() => {
                dispatch(delToolsCat(tile.category_name));
              }}
              aria-label={`Remove ${label}`}
            >
              <Trash2 className="h-4 w-4 bg-danger" />
            </Button>
          </>
        )}
        {(!isSelected || isVaultsTile) && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="text-foreground hover:text-foreground font-medium"
            onClick={() => onOpenDialog(tile, isVaultsTile ? 'select' : 'create')}
            aria-label={isVaultsTile ? `Select ${label}` : `Configure ${label}`}
          >
            <span>Configure</span> <MoveRight className="h-5 w-5" />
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
  console.log(category);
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
