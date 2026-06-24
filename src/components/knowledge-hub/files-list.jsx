import { setTabValue } from '@/redux/slices/kHubSlice';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import Flex from '../ui/flex';
import FileListHeader from './comp/files-list-header';
import { tabsList } from './comp/tab-config';
import FilesListTable from './files-list-table';
import KhFooter from './kh-footer';
import { DialogTitle, DialogDescription } from '../ui/dialog';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';

export default function FilesList() {
  const dispatch = useDispatch();
  const { isModalOpen: mode } = useSelector((state) => state.kHub);

  return (
    <Flex className="flex-col gap-2">
      {mode === FILE_UPLOAD_MODE.ADD && (
        <>
          <DialogTitle>Create Knowledge Hub</DialogTitle>
          <DialogDescription>
            Store the files and knowledge your AI agents will use for answering questions,
            reasoning, and workflows.
          </DialogDescription>
        </>
      )}

      <FileListHeader />

      <FilesListTable />

      <KhFooter
        value={tabsList[2].val}
        onNextClick={() => dispatch(setTabValue(tabsList[2].val))}
      />
    </Flex>
  );
}

FilesList.propTypes = {
  disabledNext: PropTypes.bool,
};
