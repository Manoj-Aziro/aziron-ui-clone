import { useState } from 'react';
import PropTypes from 'prop-types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function ForkFlowDialog({ open, onOpenChange, sourceFlow, onConfirm }) {
  const formKey = `${sourceFlow?.id ?? sourceFlow?.name ?? 'flow'}-${open ? 'open' : 'closed'}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <ForkFlowDialogForm
          key={formKey}
          sourceFlow={sourceFlow}
          onConfirm={onConfirm}
          onOpenChange={onOpenChange}
        />
      </DialogContent>
    </Dialog>
  );
}

function ForkFlowDialogForm({ sourceFlow, onConfirm, onOpenChange }) {
  const defaultName = `${sourceFlow?.name || 'Flow'} copy`;
  const defaultDescription = sourceFlow?.description ?? '';
  const defaultVisibility = sourceFlow?.visibility === 'public' ? 'public' : 'private';

  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState(defaultDescription);
  const [visibility, setVisibility] = useState(defaultVisibility);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Fork flow</DialogTitle>
        <DialogDescription>
          Create a copy of this flow with a new name and visibility.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3 py-2">
        <div>
          <label
            htmlFor="fork-flow-name"
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            Name
          </label>
          <input
            id="fork-flow-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
            placeholder="Flow copy name"
          />
        </div>

        <div>
          <label
            htmlFor="fork-flow-description"
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            Description
          </label>
          <textarea
            id="fork-flow-description"
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            placeholder="Optional description"
          />
        </div>

        <div>
          <label
            htmlFor="fork-flow-visibility"
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            Visibility
          </label>
          <select
            id="fork-flow-visibility"
            value={visibility}
            onChange={(event) => setVisibility(event.target.value)}
            className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
          >
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => {
            const trimmedName = name.trim();
            if (!trimmedName) return;
            onConfirm?.({
              name: trimmedName,
              description: description.trim(),
              visibility,
            });
            onOpenChange(false);
          }}
          disabled={!name.trim()}
        >
          Create fork
        </Button>
      </DialogFooter>
    </>
  );
}

const sourceFlowShape = PropTypes.shape({
  description: PropTypes.string,
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  visibility: PropTypes.string,
});

ForkFlowDialog.propTypes = {
  onConfirm: PropTypes.func,
  onOpenChange: PropTypes.func.isRequired,
  open: PropTypes.bool.isRequired,
  sourceFlow: sourceFlowShape,
};

ForkFlowDialogForm.propTypes = {
  onConfirm: PropTypes.func,
  onOpenChange: PropTypes.func.isRequired,
  sourceFlow: sourceFlowShape,
};
