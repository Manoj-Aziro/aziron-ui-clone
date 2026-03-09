import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

import { createVault, updateVault } from '@/services/apiService';
import { invalidateVaultCache } from '@/hooks/use-vault-value';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const initialFormState = {
  keyName: '',
  value: '',
  category: 'workspace',
};

const CATEGORY_OPTIONS = ['workspace', 'credential', 'project', 'agent'].sort();

export function CreateVaultDialog({
  open,
  onOpenChange,
  onSecretCreated,
  onVaultCreated: onVaultCreatedProp,
  editKey = null,
  editVault = null,
}) {
  const onVaultCreated = onSecretCreated ?? onVaultCreatedProp;
  const [form, setForm] = useState(initialFormState);
  const [errors, setErrors] = useState({});
  const [isCreating, setIsCreating] = useState(false);
  const isEdit = !!editKey;

  // Reset state helper
  const resetState = useCallback(() => {
    setForm(initialFormState);
    setErrors({});
    setIsCreating(false);
  }, []);

  // Pre-fill form in edit mode or when creating from selected text
  useEffect(() => {
    if (open && isEdit && editVault) {
      setForm({
        keyName: editVault.key || '',
        value: typeof editVault.value === 'string' ? editVault.value : '',
        category: editVault.category || 'workspace',
      });
    } else if (open && !isEdit && editVault?.value) {
      // Pre-populate value name when creating from selected text
      setForm({
        ...initialFormState,
        value: editVault.value,
      });
    } else if (open && !isEdit) {
      setForm(initialFormState);
    }
    if (!open) {
      resetState();
    }
  }, [open, isEdit, editVault, resetState]);

  const handleDialogOpenChange = useCallback(
    (nextOpen) => {
      if (!nextOpen) resetState();
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, resetState]
  );

  const validate = useCallback((values) => {
    const validationErrors = {};

    if (!values.keyName.trim()) {
      validationErrors.keyName = 'Key name is required.';
    } else if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(values.keyName)) {
      validationErrors.keyName = 'Only letters, numbers and underscores allowed.';
    }

    if (!values.value.trim()) {
      validationErrors.value = 'Vault value is required.';
    }

    if (!values.category) {
      validationErrors.category = 'Please select a category.';
    }

    return validationErrors;
  }, []);

  const handleFieldChange = useCallback((field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  }, []);

  const handleCreateOrUpdateVault = useCallback(async () => {
    const validationErrors = validate(form);
    if (Object.values(validationErrors).some(Boolean)) {
      setErrors(validationErrors);
      return;
    }
    setIsCreating(true);
    setErrors({});
    try {
      const payload = {
        key: form.keyName.trim(),
        value: form.value.trim(),
        description: '',
        metadata: {},
      };
      let response;
      if (isEdit && editKey) {
        // PUT update
        response = await updateVault(editKey, payload);
        // Invalidate cache for the updated key
        invalidateVaultCache(editKey);
        toast.success('Vault updated successfully.');
      } else {
        // POST create
        response = await createVault({
          ...payload,
          category: form.category,
        });
        toast.success('Vault created successfully.');
      }
      onVaultCreated?.(response.data?.data || payload);
      handleDialogOpenChange(false);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        (isEdit
          ? 'Unable to update Vault key. Please try again.'
          : 'Unable to create Vault key. Please try again.');
      toast.error(errorMessage);
    } finally {
      setIsCreating(false);
    }
  }, [form, handleDialogOpenChange, onVaultCreated, validate, isEdit, editKey]);

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange} bodyClassName="p-0">
      <DialogContent className="max-w-2xl p-0">
        <DialogHeader className="border-b py-3">
          <DialogTitle className="px-6">{isEdit ? 'Edit Secret' : 'Add Secret'}</DialogTitle>
          <DialogDescription className="px-6">
            Securely store keys and secret values your AI agents and workflows can reference without
            exposing sensitive data.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 overflow-y-auto max-h-[65vh]">
          {/* Key Name */}
          <div className="space-y-2">
            <Label htmlFor="vault-key-name">Key Name</Label>
            <span className="ml-1 text-destructive">*</span>
            <Input
              id="vault-key-name"
              placeholder="e.g., stripe_secret_key"
              value={form.keyName}
              onChange={(e) => handleFieldChange('keyName', e.target.value)}
              disabled={isEdit} // Do not allow editing key name
              required
            />
            <p className="text-xs text-muted-foreground">
              Choose a unique name. This will be used inside prompts like:{' '}
              <code className="inline-block">{`{{${form.keyName?.trim() || 'your_access_key_id'}}}`}</code>
            </p>
            {errors.keyName && <p className="text-sm text-destructive">{errors.keyName}</p>}
            <p className="text-sm font-medium">Used as </p>
            <p className="text-xs text-muted-foreground">
              <code>{`{{${form.keyName?.trim() || 'your_access_key_id'}}}`}</code>
            </p>
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label>Secret Type</Label>
            <span className="ml-1 text-destructive">*</span>
            <Select
              value={form.category}
              onValueChange={(value) => handleFieldChange('category', value)}
              disabled={isEdit}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_OPTIONS.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Used to authenticate external services.</p>
            {errors.category && <p className="text-sm text-destructive">{errors.category}</p>}
          </div>

          {/* Value */}
          <div className="space-y-2">
            <Label htmlFor="vault-value">Value</Label>
            <span className="ml-1 text-destructive">*</span>
            <Textarea
              id="vault-value"
              placeholder={
                isEdit ? 'Enter new value (leave blank to keep unchanged)' : 'Enter Vault value'
              }
              value={form.value}
              onChange={(e) => handleFieldChange('value', e.target.value)}
              rows={4}
            />
            <p className="text-xs text-muted-foreground">
              This value will be encrypted immediately after saving.
            </p>
            {errors.value && <p className="text-sm text-destructive">{errors.value}</p>}
          </div>

          {errors.form && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.form}
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-3">
          <Button
            variant="outline"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button onClick={handleCreateOrUpdateVault} disabled={isCreating} variant="primary">
            {isCreating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : isEdit ? (
              'Update vault'
            ) : (
              'Add to vault'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

CreateVaultDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  onSecretCreated: PropTypes.func,
  onVaultCreated: PropTypes.func,
  editKey: PropTypes.string,
  editVault: PropTypes.object,
};
