import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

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
  const { t } = useTranslation('vault-dialog');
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
      validationErrors.keyName = t('keyNameRequired');
    }

    if (!values.value.trim()) {
      validationErrors.value = t('valueRequired');
    }

    if (!values.category) {
      validationErrors.category = t('secretTypeRequired');
    }

    return validationErrors;
  }, [t]);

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
        toast.success(t('updateSuccessToast'));
      } else {
        // POST create
        response = await createVault({
          ...payload,
          category: form.category,
        });
        toast.success(t('createSuccessToast'));
      }
      onVaultCreated?.(response.data?.data || payload);
      handleDialogOpenChange(false);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        (isEdit
          ? t('updateErrorToast')
          : t('createErrorToast'));
      toast.error(errorMessage);
    } finally {
      setIsCreating(false);
    }
  }, [form, handleDialogOpenChange, onVaultCreated, validate, isEdit, editKey, t]);

  const getCategoryLabel = useCallback((category) => {
    const key = `category${category.charAt(0).toUpperCase() + category.slice(1)}`;
    return t(key);
  }, [t]);

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange} bodyClassName="p-0">
      <DialogContent className="max-w-4xl p-0">
        <DialogHeader className="border-b py-5">
          <DialogTitle className="px-6">{isEdit ? t('dialogTitleEdit') : t('dialogTitleCreate')}</DialogTitle>
          <DialogDescription className="px-6 text-sm">
            {t('dialogDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 overflow-y-auto max-h-[65vh] space-y-4">
          {/* Key Name */}
          <div className="space-y-2">
            <Label htmlFor="vault-key-name">{t('keyNameLabel')}</Label>
            <span className="ml-1 text-destructive">*</span>
            <Input
              id="vault-key-name"
              placeholder={t('keyNamePlaceholder')}
              value={form.keyName}
              onChange={(e) => handleFieldChange('keyName', e.target.value)}
              disabled={isEdit} // Do not allow editing key name
              required
              isError={errors.keyName}
            />
            <div>
              {errors.keyName && <p className="text-sm text-destructive">{errors.keyName}</p>}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium">{t('usedAsLabel')}</p>
            <p className="text-sm text-muted-foreground">
              <code>{`{{${form.keyName?.trim() || 'your_access_key_id'}}}`}</code>
            </p>
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label>{t('secretTypeLabel')}</Label>
            <span className="ml-1 text-destructive">*</span>
            <Select
              value={form.category}
              onValueChange={(value) => handleFieldChange('category', value)}
              disabled={isEdit}
            >
              <SelectTrigger isError={errors.category}>
                <SelectValue placeholder={t('secretTypePlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_OPTIONS.map((category) => (
                  <SelectItem key={category} value={category}>
                    {getCategoryLabel(category)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {errors.category ? (
              <p className="text-sm text-destructive">{errors.category}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t('secretTypeDescription')}
              </p>
            )}
          </div>

          {/* Value */}
          <div className="space-y-2">
            <Label htmlFor="vault-value">{t('valueLabel')}</Label>
            <span className="ml-1 text-destructive">*</span>
            <Textarea
              id="vault-value"
              placeholder={
                isEdit ? t('valuePlaceholderEdit') : t('valuePlaceholderCreate')
              }
              value={form.value}
              onChange={(e) => handleFieldChange('value', e.target.value)}
              rows={4}
              isError={errors.value}
            />

            {errors.value ? (
              <p className="text-sm text-destructive">{errors.value}</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t('valueEncryptionNote')}
              </p>
            )}
          </div>

          {errors.form && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {errors.form}
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-5">
          <Button
            variant="secondary"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isCreating}
          >
            {t('cancelButton')}
          </Button>
          <Button onClick={handleCreateOrUpdateVault} disabled={isCreating} variant="default">
            {isCreating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('savingButton')}
              </>
            ) : isEdit ? (
              t('updateButton')
            ) : (
              t('addButton')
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
