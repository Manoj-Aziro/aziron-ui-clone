import { Button } from '@/components/ui/button';
import Flex from '@/components/ui/flex';
import { useDispatch, useSelector } from 'react-redux';
import { convertBytesToMB, handleFileUpload, initDB } from '../utils';
import { DB_NAME, KHUB_RESOURCES, STORE_NAME } from '@/constants';
import { clearData, removeTableDataById } from '@/redux/slices/kHubSlice';
import { delCollnsNdInvalQry, handleInput } from '../utils/form-utils';
import { queryClient } from '@/main';
import DropZone from '@/components/drop-zone';
import { Upload } from 'lucide-react';
import { getMode } from '../utils/edit-modal';
import { useMemo } from 'react';
import Text from '@/components/ui/text';

export default function FileListHeader() {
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
