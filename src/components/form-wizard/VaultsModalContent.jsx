import PropTypes from 'prop-types';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { DialogFooter } from '../ui/dialog';
import { Label } from '../ui/label';
import { Separator } from '../ui/separator';

export function VaultsModalContent({
  items,
  selectedVaultKeys,
  onToggleSelection,
  onSave,
  onCancel,
}) {
  return (
    <>
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No vaults available yet.
          </div>
        ) : (
          <div className="rounded-xl border border-border/60 bg-muted/5 max-h-[420px] overflow-y-auto">
            {items.map((vault, index) => {
              const vaultKey = vault?.key;
              const isChecked = selectedVaultKeys.includes(vaultKey);
              return (
                <div key={vaultKey}>
                  {index > 0 && <Separator />}
                  <Label
                    htmlFor={`vault-${vaultKey}`}
                    className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground hover:bg-muted/20 cursor-pointer"
                  >
                    <Checkbox
                      id={`vault-${vaultKey}`}
                      checked={isChecked}
                      onCheckedChange={(checked) => onToggleSelection(vaultKey, checked)}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="font-medium">{vaultKey}</div>
                    </div>
                  </Label>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={onSave}>
          Save selection ({selectedVaultKeys.length} selected)
        </Button>
      </DialogFooter>
    </>
  );
}

VaultsModalContent.propTypes = {
  items: PropTypes.array.isRequired,
  selectedVaultKeys: PropTypes.array.isRequired,
  onToggleSelection: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
