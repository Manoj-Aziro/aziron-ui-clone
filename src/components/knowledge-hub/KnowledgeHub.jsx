import { useState } from 'react';
import { CreateNewIcon } from '@/components/icons/CreateNewIcon';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import Text from '@/components/ui/text';

import { Tabs } from '@/components/ui/tabs';
import { setTabValue,
  toggleModal,
  setSelectedHubs,
  incrementSelectionResetToken,
} from '@/redux/slices/kHubSlice';
import { TabsContent } from '@radix-ui/react-tabs';
import { useDispatch, useSelector } from 'react-redux';

import { K_H_UPLOAD, K_HUB_ACTIONS_FILES, MAX_FILE_SIZE_MB, MB } from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import PropTypes from 'prop-types';
import { tabsList } from './comp/tabs-list';
import { handleInput } from './utils/form-utils';
import { queryClient } from '@/main';
import { Plus, Trash2 } from 'lucide-react';
import { deleteKnowledgeHub } from './comp/const';

export default function KnowledgeHubInitial({ isTitleBtn = true, modalOnly = false }) {
  const dispatch = useDispatch();
  const { tableData, isModalOpen: mode, tabValue, selectedHubs } = useSelector((state) => state.kHub);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const selectedCount = selectedHubs.length;

  const handlePrimaryAction = () => {
    if (selectedCount > 0) {
      setConfirmOpen(true);
      return;
    }
    dispatch(toggleModal(true));
  };

  const handleBulkDelete = async () => {
    if (!selectedCount) return;
    const ids = selectedHubs.map((hub) => hub?.id).filter(Boolean);
    if (!ids.length) {
      setConfirmOpen(false);
      return;
    }
    setIsBulkDeleting(true);
    try {
      await Promise.all(ids.map((id) => deleteKnowledgeHub(id)));
      dispatch(setSelectedHubs([]));
      dispatch(incrementSelectionResetToken());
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
          // dispatch(stat)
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

            {!isTitleBtn && <span>Add Knowledge Hub</span>}

            {isTitleBtn && <span>Create Knowledge Hub</span>}
          </Button>
        </DialogTrigger>
      )}

        <DialogContent className="overflow-auto lg:max-w-3xl">
          <DialogHeader>
            <input
              //? Reason: the file input wasn't reliably triggering onChange when re-selecting files with the same filenames.
              //? Using a randomized key forces React to remount the input so selecting files with identical names still fires the handler.
              //[[K_H_UPLOAD_INPUT| input element]]
              // eslint-disable-next-line react-hooks/purity
              key={Math.random()}
              id={K_H_UPLOAD}
              type="file"
              accept=".csv,.txt,.pdf,.docx,.xlsx"
              multiple
              size={MAX_FILE_SIZE_MB * MB}
              onChange={(e) => handleInput(e, tableData, dispatch)}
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
    <main className="flex gap-2.5 flex-col justify-center items-center h-full text-center transition-all duration-300 text-sm md:text-base">
      {!isTitleBtn && <CreateNewIcon />}

      {!isTitleBtn && (
        <Text>Create your first Knowledge Hub to begin uploading and embedding documents.</Text>
      )}

      <Button
        data-obj=""
        data-edit="add"
        type="button"
        id={VIEW_KHUB}
        variant={selectedCount > 0 ? 'destructive' : 'primary'}
        className="gap-2"
        onClick={handlePrimaryAction}
      >
        {selectedCount > 0 ? <Trash2 /> : <Plus />}
        <span>
          {selectedCount > 0 ? `Delete Selected (${selectedCount})` : 'Add Knowledge Hub'}
        </span>
      </Button>

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => dispatch(toggleModal(open))}
        className="py-3"
      >
        <DialogContent className="lg:max-w-3xl pt-5">
          <DialogHeader className="px-6">
            <DialogTitle>Create Knowledge Hub</DialogTitle>

            <DialogDescription>
              Store the files and knowledge your AI agents will use for answering questions,
              reasoning, and workflows.
            </DialogDescription>

            <input
              //? Reason: the file input wasn't reliably triggering onChange when re-selecting files with the same filenames.
              //? Using a randomized key forces React to remount the input so selecting files with identical names still fires the handler.
              //[[K_H_UPLOAD_INPUT| input element]]
              key={Math.random()}
              id={K_H_UPLOAD}
              type="file"
              accept=".csv,.txt,.pdf,.docx,.xlsx"
              multiple
              size={MAX_FILE_SIZE_MB * MB}
              onChange={(e) => handleInput(e, tableData, dispatch)}
              hidden
            />
          </DialogHeader>

          <Tabs activationMode="manual" value={tabValue}>
            {tabsList.map((tab) => (
              <TabsContent
                className="focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 mt-2"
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
