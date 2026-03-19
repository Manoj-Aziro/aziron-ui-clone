import { setTabValue } from '@/redux/slices/kHubSlice';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import Flex from '../ui/flex';
import FileListHeader from './comp/files-list-header';
import { tabsList } from './comp/tabs-list';
import FilesListTable from './files-list-table';
import KhFooter from './kh-footer';

export default function FilesList() {
  const dispatch = useDispatch();

  return (
    <Flex className="flex-col gap-2">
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
