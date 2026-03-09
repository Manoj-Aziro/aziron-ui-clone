import { DB_NAME, KHUB_RESOURCES, STORE_NAME } from '@/constants';
import { queryClient } from '@/lib/queryUtils';
import { clearData, removeTableDataById, setTabValue } from '@/redux/slices/kHubSlice';
import { Upload } from 'lucide-react';
import PropTypes from 'prop-types';
import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../ui/button';
import Flex from '../ui/flex';
import Text from '../ui/text';
import { tabsList } from './comp/tabs-list';
import FilesListTable from './files-list-table';
import KhFooter from './kh-footer';
import { convertBytesToMB, handleFileUpload, initDB } from './utils';
import { getMode } from './utils/edit-modal';
import { delCollnsNdInvalQry, handleInput } from './utils/form-utils';
import DropZone from '../drop-zone';

export default function FilesList() {
  const dispatch = useDispatch();

  const mode = getMode();

  return (
    <Flex className="flex-col gap-2">
      <FileListHeader />

      <FilesListTable />

      <KhFooter
        value="form"
        onNextClick={() => dispatch(setTabValue(tabsList[2].val))}
        isNextBtnHidden={mode === 'view'}
      />
    </Flex>
  );
}

FilesList.propTypes = {
  disabledNext: PropTypes.bool,
};

function FileListHeader() {
  const mode = getMode();
  const dispatch = useDispatch();
  const { tableData, resource } = useSelector((state) => state.kHub);

  const { isChecked, totSize } = useMemo(() => {
    const acc = tableData.reduce(
      (acc, file) => {
        acc.totByteSize += file.size ?? 0;

        if (!acc.isChecked && file.isChecked) acc.isChecked = true;
        return acc;
      },
      { totByteSize: 0, isChecked: false }
    );

    return {
      ...acc,
      totSize: convertBytesToMB(acc.totByteSize),
    };
  }, [tableData]);

  return (
    <Flex className="justify-between items-center">
      <Text>
        <span>Total Files: {tableData.length} | Total Size:</span>

        <span>{totSize === null ? '-' : totSize}</span>
      </Text>

      <Flex className="gap-2">
        {isChecked && (
          <Button
            onClick={async () => {
              const db = await initDB(DB_NAME);
              const tx = db.transaction(STORE_NAME, 'readwrite');

              const arr = [];

              tableData.forEach((e) => {
                if (e.isChecked) {
                  if (typeof e.id === 'number') {
                    tx.objectStore(STORE_NAME).delete(e.id);
                  } else {
                    // dispatch(clearData());
                    arr.push(e);
                  }
                  dispatch(removeTableDataById(e.id));
                }
              });
              await tx.done;

              if (arr.length > 0) {
                dispatch(clearData());

                await delCollnsNdInvalQry(
                  resource.id,
                  arr.map((e) => e.id)
                );

                queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
              }
            }}
            variant="outline"
            size="sm"
          >
            <span>Delete Selected</span>
          </Button>
        )}

        {mode !== 'view' && (
          <DropZone
            onDrop={(e) => {
              handleInput(e, tableData, dispatch);
            }}
          >
            <Button variant="primary" onClick={handleFileUpload} size="sm">
              <Upload />

              <span>Upload files</span>
            </Button>
          </DropZone>
        )}
      </Flex>
    </Flex>
  );
}
