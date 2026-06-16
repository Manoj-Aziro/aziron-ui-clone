import { useTranslation } from 'react-i18next';

import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { FlowPublishDialog } from '@/components/flow-builder/comp/FlowPublishDialog';
import { FlowUnpublishDialog } from '@/components/flow-builder/comp/FlowUnpublishDialog';
import { FlowImportDialog } from '@/components/flow-builder/comp/FlowImportDialog';
import { FlowsListView } from '@/components/flow-builder/comp/FlowsListView';
import { useFlowsPage } from '@/components/flow-builder/hooks';

function Flows() {
  const { t } = useTranslation('flows');
  const {
    loading,
    error,
    hasFlows,
    searchQuery,
    setSearchQuery,
    statFilter,
    setStatFilter,
    statChipClass,
    toggleStatFilter,
    total,
    publicN,
    privateN,
    errorN,
    filteredFlows,
    handleCreateFlow,
    handleOpenFlow,
    handleEditFlow,
    handleImportFlow,
    importDialogOpen,
    setImportDialogOpen,
    handleImportFlowConfirm,
    handleForkFlow,
    handleDeleteFlow,
    flowPendingDelete,
    deletingFlowId,
    handleConfirmDeleteFlow,
    handleDeleteDialogOpenChange,
    flowPendingPublish,
    flowPendingUnpublish,
    publishingFlowId,
    handlePublishFlow,
    handleConfirmPublishFlow,
    handlePublishDialogOpenChange,
    handleUnpublishFlow,
    handleConfirmUnpublishFlow,
    handleUnpublishDialogOpenChange,
  } = useFlowsPage();

  return (
    <>
      <FlowsListView
        loading={loading}
        error={error}
        hasFlows={hasFlows}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        statFilter={statFilter}
        setStatFilter={setStatFilter}
        statChipClass={statChipClass}
        toggleStatFilter={toggleStatFilter}
        total={total}
        publicN={publicN}
        privateN={privateN}
        errorN={errorN}
        filteredFlows={filteredFlows}
        onCreateFlow={handleCreateFlow}
        onImportFlow={handleImportFlow}
        onOpenFlow={handleOpenFlow}
        onEditFlow={handleEditFlow}
        onForkFlow={handleForkFlow}
        onDeleteFlow={handleDeleteFlow}
        onPublishFlow={handlePublishFlow}
        onUnpublishFlow={handleUnpublishFlow}
      />

      <ConfirmDialog
        open={Boolean(flowPendingDelete)}
        onClose={handleDeleteDialogOpenChange}
        onConfirm={handleConfirmDeleteFlow}
        title={t('deleteDialog.title', {
          name: flowPendingDelete?.name || t('deleteDialog.defaultFlowName'),
        })}
        description={t('deleteDialog.description')}
        confirmText={t('deleteDialog.confirm')}
        loading={Boolean(deletingFlowId)}
      />

      <FlowPublishDialog
        open={Boolean(flowPendingPublish)}
        onOpenChange={handlePublishDialogOpenChange}
        flowName={flowPendingPublish?.name}
        busy={Boolean(publishingFlowId)}
        versionLabel={flowPendingPublish?.latest_version}
        onConfirm={async () => {
          try {
            await handleConfirmPublishFlow(flowPendingPublish?.latest_version);
          } catch {
            // keep dialog open on error
          }
        }}
      />

      <FlowUnpublishDialog
        open={Boolean(flowPendingUnpublish)}
        onOpenChange={handleUnpublishDialogOpenChange}
        flowName={flowPendingUnpublish?.name}
        busy={Boolean(publishingFlowId)}
        onConfirm={async () => {
          try {
            await handleConfirmUnpublishFlow();
          } catch {
            // keep dialog open on error
          }
        }}
      />

      <FlowImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        onImport={handleImportFlowConfirm}
      />
    </>
  );
}

export default Flows;
