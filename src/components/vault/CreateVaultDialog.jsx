import { useCallback, useEffect, useState } from 'react';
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

const CATEGORY_OPTIONS = ['workspace', 'project', 'agent'];

export function CreateVaultDialog({
  open,
  onOpenChange,
  onSecretCreated,
  onVaultCreated: onVaultCreatedProp,
}) {
  const onVaultCreated = onSecretCreated ?? onVaultCreatedProp;
  const [form, setForm] = useState(initialFormState);
  const [errors, setErrors] = useState({});
  const [isCreating, setIsCreating] = useState(false);

  const resetState = useCallback(() => {
    setForm(initialFormState);
    setErrors({});
    setIsCreating(false);
  }, []);

  useEffect(() => {
    if (!open) resetState();
  }, [open, resetState]);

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

  const handleCreateVault = useCallback(async () => {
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
        category: form.category,
      };

      // TODO: Replace with actual API call
      // await createVaultApi(payload);

      toast.success('Vault key created successfully.');
      onVaultCreated?.(payload);
      handleDialogOpenChange(false);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'Unable to create Vault key. Please try again.';
      toast.error(errorMessage);
    } finally {
      setIsCreating(false);
    }
  }, [form, handleDialogOpenChange, onVaultCreated, validate]);

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Secret</DialogTitle>
          <DialogDescription>
            Securely store keys and secret values your AI agents and workflows can reference without
            exposing sensitive data.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Key Name */}
          <div className="space-y-2">
            <Label htmlFor="vault-key-name">Key Name</Label>
            <Input
              id="vault-key-name"
              placeholder="your_access_key_id"
              value={form.keyName}
              onChange={(e) => handleFieldChange('keyName', e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Used inside prompts like:{' '}
              <code>{`{{${form.keyName?.trim() || 'your_access_key_id'}}}`}</code>
            </p>
            {errors.keyName && <p className="text-sm text-destructive">{errors.keyName}</p>}
          </div>

          {/* Value */}
          <div className="space-y-2">
            <Label htmlFor="vault-value">Value</Label>
            <Textarea
              id="vault-value"
              placeholder="Enter Vault value"
              value={form.value}
              onChange={(e) => handleFieldChange('value', e.target.value)}
              rows={4}
            />
            {errors.value && <p className="text-sm text-destructive">{errors.value}</p>}
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label>Category</Label>
            <Select
              value={form.category}
              onValueChange={(value) => handleFieldChange('category', value)}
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
            {errors.category && <p className="text-sm text-destructive">{errors.category}</p>}
          </div>

          {errors.form && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.form}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button onClick={handleCreateVault} disabled={isCreating} variant="primary">
            {isCreating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Add to vault'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
