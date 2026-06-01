import { useTranslation } from 'react-i18next';

import ConfirmDialog from '@/components/ui/ConfirmDialog';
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
    handleForkFlow,
    handleDeleteFlow,
    flowPendingDelete,
    deletingFlowId,
    handleConfirmDeleteFlow,
    handleDeleteDialogOpenChange,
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
        onOpenFlow={handleOpenFlow}
        onEditFlow={handleEditFlow}
        onForkFlow={handleForkFlow}
        onDeleteFlow={handleDeleteFlow}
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
    </>
  );
}

export default Flows;
