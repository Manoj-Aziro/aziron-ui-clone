import { CreateNewIcon } from '@/components/icons/CreateNewIcon';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Dialog, DialogContent, DialogHeader, DialogTrigger } from '@/components/ui/dialog';
import Text from '@/components/ui/text';
import { useState } from 'react';

import { Tabs } from '@/components/ui/tabs';
import {
  incrementSelectionResetToken,
  setSelectedHubs,
  setTabValue,
  toggleModal,
} from '@/redux/slices/kHubSlice';
import { TabsContent } from '@radix-ui/react-tabs';
import { useDispatch, useSelector } from 'react-redux';

import { K_H_UPLOAD, K_HUB_ACTIONS_FILES, MAX_FILE_SIZE_MB, MB } from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { queryClient } from '@/lib/queryUtils';
import { Plus, Trash2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { deleteKnowledgeHub } from './comp/const';
import { tabsList } from './comp/tabs-list';
import { handleInput } from './utils/form-utils';
import { useTranslation } from 'react-i18next';

export default function KnowledgeHubInitial({ isTitleBtn = true, modalOnly = false }) {
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'table.actionBtns' });
  const {
    tableData,
    isModalOpen: mode,
    tabValue,
    selectedHubs,
  } = useSelector((state) => state.kHub);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  // B8 fix: increment after each file selection so React remounts the input without
  // re-keying on every render (which is what key={Math.random()} was doing).
  const [fileInputKey, setFileInputKey] = useState(0);

  const selectedCount = selectedHubs.length;

  const handlePrimaryAction = () => {
    if (selectedCount > 0) {
      setConfirmOpen(true);
      return;
    }
    dispatch(toggleModal(FILE_UPLOAD_MODE.ADD));
    dispatch(setTabValue(tabsList[0].val));
  };

  const handleBulkDelete = async () => {
    if (!selectedCount) return;
    const ids = selectedHubs.map((hub) => hub?.id).filter(Boolean);
    if (!ids.length) {
      setConfirmOpen(false);
      return;
    }
    setIsBulkDeleting(true);
    dispatch(setSelectedHubs([]));
    dispatch(incrementSelectionResetToken());
    try {
      await Promise.all(ids.map((id) => deleteKnowledgeHub(id)));
      setConfirmOpen(false);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const dialogContent = (
    <Dialog
      open={Boolean(mode)}
      onOpenChange={(open) => {
        if (open) return;

        dispatch(toggleModal(null));
        queryClient.invalidateQueries({ queryKey: [K_HUB_ACTIONS_FILES] });
      }}
    >
      {!modalOnly && (
        <DialogTrigger asChild>
          <Button
            data-obj=""
            type="button"
            variant="primary"
            onClick={() => {
              dispatch(toggleModal(FILE_UPLOAD_MODE.ADD));
              dispatch(setTabValue(tabsList[0].val));
            }}
          >
            <span>+</span>

            {!isTitleBtn && <span>{t('addKnowlegeHub', 'Add Knowledge Hub')}</span>}

            {isTitleBtn && <span>{t('createKnowledgeHub', 'Create Knowledge Hub')}</span>}
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="overflow-auto lg:max-w-3xl">
        <DialogHeader>
          <input
            //? Reason: the file input wasn't reliably triggering onChange when re-selecting files with the same filenames.
            //? B8 fix: use a stable incrementing key instead of Math.random() (which re-mounts the
            //? input on EVERY render). The counter is bumped once after each successful file pick.
            //[[K_H_UPLOAD_INPUT| input element]]
            key={fileInputKey}
            id={K_H_UPLOAD}
            type="file"
            accept=".csv,.txt,.pdf,.doc,.docx,.xlsx,.png,.jpg,.jpeg,.gif,.webp"
            multiple
            size={MAX_FILE_SIZE_MB * MB}
            onChange={(e) => {
              handleInput(e, tableData, dispatch);
              setFileInputKey((k) => k + 1);
            }}
            hidden
          />
        </DialogHeader>

        <Tabs activationMode="manual" value={tabValue}>
          {tabsList.map((tab) => (
            <TabsContent
              className="focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
              key={tab.val}
              value={tab.val}
            >
              {tab.comp}
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );

  // If modalOnly is true, just return the dialog without wrapper
  if (modalOnly) {
    return dialogContent;
  }

  return (
    <main
      data-testid="khub-initial-page"
      className="flex gap-2.5 flex-col justify-center items-center h-full text-center transition-all duration-300 text-sm md:text-base"
    >
      {!isTitleBtn && <CreateNewIcon />}

      {!isTitleBtn && (
        <Text>Create your first Knowledge Hub to begin uploading and embedding documents.</Text>
      )}

      <Button
        data-obj=""
        type="button"
        variant={isTitleBtn && selectedCount > 0 ? 'destructive' : 'primary'}
        className="gap-2"
        onClick={handlePrimaryAction}
      >
        {isTitleBtn && selectedCount > 0 ? <Trash2 /> : <Plus />}
        <span>
          {isTitleBtn && selectedCount > 0
            ? `${t('deleteSeclected', 'Delete Selected')} (${selectedCount})`
            : t('addKnowlegeHub', 'Add Knowledge Hub')}
        </span>
      </Button>

      <Dialog open={mode} onOpenChange={(open) => dispatch(toggleModal(open))} className="py-3">
        <DialogContent className="lg:max-w-3xl pt-5 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 shrink-0">
            <input
              //? Reason: the file input wasn't reliably triggering onChange when re-selecting files with the same filenames.
              //? B8 fix: use a stable incrementing key instead of Math.random() (which re-mounts the
              //? input on EVERY render). The counter is bumped once after each successful file pick.
              //[[K_H_UPLOAD_INPUT| input element]]
              key={fileInputKey}
              id={K_H_UPLOAD}
              type="file"
              accept=".csv,.txt,.pdf,.doc,.docx,.xlsx,.png,.jpg,.jpeg,.gif,.webp"
              multiple
              size={MAX_FILE_SIZE_MB * MB}
              onChange={(e) => {
                handleInput(e, tableData, dispatch);
                setFileInputKey((k) => k + 1);
              }}
              hidden
            />
          </DialogHeader>

          <Tabs activationMode="manual" value={tabValue} className="flex-1 min-h-0">
            {tabsList.map((tab) => (
              <TabsContent
                className="focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 mt-0"
                key={tab.val}
                value={tab.val}
              >
                {tab.comp}
              </TabsContent>
            ))}
          </Tabs>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onClose={(open) => {
          if (isBulkDeleting) return;
          setConfirmOpen(open);
        }}
        onConfirm={handleBulkDelete}
        title="Delete selected knowledge hubs?"
        description={
          <p className="text-sm text-muted-foreground">
            This action cannot be undone and will permanently remove the selected resources.
          </p>
        }
        confirmText={isBulkDeleting ? 'Deleting...' : `Delete ${selectedCount} selected`}
        variant="destructive"
        loading={isBulkDeleting}
        icon={Trash2}
      />
    </main>
  );
}

KnowledgeHubInitial.propTypes = {
  isTitleBtn: PropTypes.bool,
  modalOnly: PropTypes.bool,
};
