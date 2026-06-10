import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { EmptyState } from '@/components/EmptyState';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CreateVaultDialog } from '@/components/vault/CreateVaultDialog';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { VaultTable } from '@/components/vault';
import { getVaults, deleteVault } from '@/services/apiService';
import { invalidateVaultCache } from '@/hooks/use-vault-value';
import { toast } from 'sonner';

// Mock function to simulate API call

function Vaults() {
  const { t } = useTranslation('vaults');
  // Fetch vaults from API
  const fetchVaults = async () => {
    const response = await getVaults();
    return response.data.data.env_variables;
  };

  const [open, setOpen] = useState(false);
  const [editKey, setEditKey] = useState(null);
  const [editVault, setEditVault] = useState(null);
  const [secrets, setSecrets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, key: null });
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    // Fetch secrets on component mount
    const loadSecrets = async () => {
      setLoading(true);
      try {
        const data = await fetchVaults();
        setSecrets(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error('Failed to fetch secrets:', error);
      } finally {
        setLoading(false);
      }
    };
    loadSecrets();
  }, []);

  // Handlers for VaultTable actions
  const handleEdit = useCallback(
    ({ key, value }) => {
      setEditKey(key);
      // Try to find in local state first
      const found = secrets.find((v) => v.key === key);
      if (found) {
        setEditVault({ ...found, value });
      } else {
        setEditVault({ key, value });
      }
      setOpen(true);
    },
    [secrets]
  );

  const handleDelete = useCallback(({ key }) => {
    setDeleteDialog({ open: true, key });
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteDialog.key) return;
    setDeleteLoading(true);
    try {
      await deleteVault(deleteDialog.key);
      // Invalidate cache for the deleted key
      invalidateVaultCache(deleteDialog.key);
      setSecrets((prev) => prev.filter((v) => v.key !== deleteDialog.key));
      setDeleteDialog({ open: false, key: null });
    } catch {
      toast.error(t('deleteErrorToast'));
    } finally {
      setDeleteLoading(false);
    }
  }, [deleteDialog.key]);

  const openCreateVaultDialog = useCallback(() => {
    setEditKey(null);
    setEditVault(null);
    setOpen(true);
  }, []);

  const [resetTrigger, setResetTrigger] = useState(0);

  const handleSecretCreated = useCallback((secret) => {
    setSecrets((prev) => {
      // If editing, replace; else, add
      const idx = prev.findIndex((v) => v.key === secret.key);
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = secret;
        return copy;
      }
      return [...prev, secret];
    });
    setEditKey(null);
    setEditVault(null);
    // Trigger reset to close any open eye icons
    setResetTrigger((prev) => prev + 1);
  }, []);

  const hasSecrets = secrets.length > 0;

  return (
    <section className="space-y-6 px-4 pt-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground" data-testid="vault-heading">
            {t('pageTitle')}
          </h1>
          <p className="text-muted-foreground">{t('pageSubtitle')}</p>
        </div>
        <div className="flex-shrink-0">
          <Button
            variant="primary"
            onClick={() => openCreateVaultDialog()}
            data-testid="add-secret-button"
          >
            <Plus className="h-4 w-4" />
            {t('addSecretButton')}
          </Button>
        </div>
      </header>

      {!loading && !hasSecrets && (
        <EmptyState
          image={noDataFound}
          imageAlt="no secrets"
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          buttonLabel={t('emptyButtonLabel')}
          buttonIcon={Plus}
          onButtonClick={openCreateVaultDialog}
        />
      )}

      {/* ✅ Dialog (edit or add) */}
      <CreateVaultDialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) {
            setEditKey(null);
            setEditVault(null);
          }
        }}
        onSecretCreated={handleSecretCreated}
        editKey={editKey}
        editVault={editVault}
      />

      {!loading && hasSecrets && (
        <VaultTable
          vaults={secrets}
          loading={false}
          onEdit={handleEdit}
          onDelete={handleDelete}
          triggerReset={resetTrigger}
        />
      )}

      {loading && <VaultTable vaults={[]} loading={true} />}

      <ConfirmDialog
        open={deleteDialog.open}
        onClose={(isOpen) => {
          if (!isOpen) {
            setDeleteDialog({ open: false, key: null });
          }
        }}
        onConfirm={handleConfirmDelete}
        title={t('deleteDialogTitle')}
        description={
          <div className="flex flex-col items-start space-y-1">
            <p className="font-medium text-sm">{t('deleteDialogDescription')}</p>
            <p className="font-normal text-sm">{t('deleteDialogWarning')}</p>
            <p className="text-foreground">
              {t('deleteDialogSecretKey', { key: deleteDialog.key })}
            </p>
          </div>
        }
        confirmText={t('deleteDialogConfirm')}
        cancelText={t('deleteDialogCancel')}
        variant="destructive"
        loading={deleteLoading}
      />
    </section>
  );
}

export default Vaults;
