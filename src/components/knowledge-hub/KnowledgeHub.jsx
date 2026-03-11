import { CreateNewIcon } from '@/components/icons/CreateNewIcon';
import { Button } from '@/components/ui/button';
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
import { toggleModal } from '@/redux/slices/kHubSlice';
import { TabsContent } from '@radix-ui/react-tabs';
import { useDispatch, useSelector } from 'react-redux';

import { K_H_UPLOAD, MAX_FILE_SIZE_MB, MB, VIEW_KHUB } from '@/constants';
import PropTypes from 'prop-types';
import { tabsList } from './comp/tabs-list';
import { handleInput } from './utils/form-utils';

export default function KnowledgeHubInitial({ isTitleBtn = true }) {
  const dispatch = useDispatch();
  const { tableData, isModalOpen, tabValue } = useSelector((state) => state.kHub);

  return (
    <main className="flex gap-2.5 flex-col justify-center items-center h-full text-center transition-all duration-300 text-sm md:text-base">
      {!isTitleBtn && <CreateNewIcon />}

      {!isTitleBtn && (
        <Text>Create your first Knowledge Hub to begin uploading and embedding documents.</Text>
      )}

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          dispatch(toggleModal(open));

          console.log('open', open);

          if (open) return;

          const btn = document.getElementById(VIEW_KHUB);

          btn.attributes['data-edit'].value = '';
        }}
      >
        <DialogTrigger asChild>
          <Button
            data-obj=""
            data-edit=""
            type="button"
            id={VIEW_KHUB}
            variant="primary"
            onClick={() => {
              const btn = document.getElementById(VIEW_KHUB);

              btn.attributes['data-edit'].value = 'add';
            }}
          >
            <span>+</span>

            {!isTitleBtn && <span>Add Knowledge Hub</span>}

            {isTitleBtn && <span>Create Knowledge Hub</span>}
          </Button>
        </DialogTrigger>

        <DialogContent className="overflow-auto lg:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create Knowledge Hub</DialogTitle>

            <DialogDescription>
              Store the files and knowledge your AI agents will use for answering questions,
              reasoning, and workflows.
            </DialogDescription>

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
    </main>
  );
}

KnowledgeHubInitial.propTypes = {
  isTitleBtn: PropTypes.bool,
};
