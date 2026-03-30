import DropZone from '@/components/drop-zone';
import { Button } from '@/components/ui/button';
import Flex from '@/components/ui/flex';
import { DB_NAME, KHUB_RESOURCES, STORE_NAME } from '@/constants';
import { removeTableDataById } from '@/redux/slices/kHubSlice';
import { TriangleAlert, Upload } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { convertBytesToMB, handleFileUpload, initDB } from '../utils';
import { delCollnsNdInvalQry, handleInput } from '../utils/form-utils';
// import { getMode } from '../utils/edit-modal';
import Text from '@/components/ui/text';
import { useMemo, useState } from 'react';
import { queryClient } from '@/lib/queryUtils';
import { useTranslation } from 'react-i18next';

export default function FileListHeader() {
  const dispatch = useDispatch();
  const {
    tableData,
    resource,
    isModalOpen: mode,
    isFetchingFiles,
  } = useSelector((state) => state.kHub);
  const [isDelMany, setIsDelMany] = useState(false);

  const { isChecked, totSize } = useMemo(() => {
    const acc = tableData.reduce(
      (acc, file) => {
        acc.totByteSize += file.size ?? 0;

        if (file.isChecked) acc.isChecked++;
        return acc;
      },
      { totByteSize: 0, isChecked: 0 }
    );

    return {
      ...acc,
      totSize: convertBytesToMB(acc.totByteSize),
    };
  }, [tableData]);

  const { t } = useTranslation('knowledgeHub');
  const tAction = (key, fallback) => t(`table.actionBtns.${key}`, fallback);
  const tList = (key, fallback) => t(`filesList.${key}`, fallback);

  return (
    <Flex className="justify-between items-center">
      {isDelMany && (
        <Flex className="justify-between items-center w-full p-4 rounded-md border border-border">
          <Text className="flex gap-2 items-center">
            <span>
              <TriangleAlert className="text-destructive" size={16} />
            </span>

            <span>
              {tList('deleteMultipleConfirm', {
                count: isChecked,
                defaultValue: 'Delete this {{count}} file(s) selected?',
              })}
            </span>
          </Text>

          <Flex className="gap-2">
            <Button type="button" variant="outline" onClick={() => setIsDelMany(false)}>
              {tAction('cancel', 'Cancel')}
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={async () => {
                try {
                  const db = await initDB(DB_NAME);
                  const tx = db.transaction(STORE_NAME, 'readwrite');

                  const arr = [];

                  // use for-of to allow await/try around the loop if needed
                  for (const e of tableData) {
                    if (e.isChecked) {
                      if (typeof e.id === 'number') {
                        tx.objectStore(STORE_NAME).delete(e.id);
                      } else {
                        // collect non-indexed items for server-side deletion
                        arr.push(e);
                      }
                      dispatch(removeTableDataById(e.id));
                    }
                  }

                  await tx.done;

                  if (arr.length > 0) {
                    // dispatch(clearData());

                    await delCollnsNdInvalQry(
                      resource.id,
                      arr.map((e) => e.id)
                    );

                    queryClient.invalidateQueries({
                      queryKey: [KHUB_RESOURCES],
                      refetchType: 'all',
                    });
                  }
                } catch (err) {
                  // surface the error to console and continue to finally block
                  console.error('Failed deleting selected files', err);
                } finally {
                  setIsDelMany(false);
                }
              }}
            >
              {tList('deleteAll', 'Delete All')}
            </Button>
          </Flex>
        </Flex>
      )}

      {!isDelMany && (
        <>
          <Text>
            <span>
              {tList('totalFiles', 'Total Files')}: {tableData.length} |{' '}
              {tList('totalSize', 'Total Size')}:
            </span>

            <span>{totSize === null ? '-' : totSize}</span>
          </Text>
          <Flex className="gap-2">
            {isChecked > 1 ? (
              <Button
                type="button"
                onClick={() => setIsDelMany(true)}
                variant="destructive"
                size="sm"
              >
                <span>{tAction('deleteSeclected', 'Delete Selected')}</span>
              </Button>
            ) : (
              <DropZone
                onDrop={(e) => {
                  handleInput(e, tableData, dispatch, mode);
                }}
              >
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleFileUpload}
                  size="sm"
                  disabled={isFetchingFiles}
                >
                  <Upload />

                  <span>{tList('uploadFiles', 'Upload files')}</span>
                </Button>
              </DropZone>
            )}
          </Flex>
        </>
      )}
    </Flex>
  );
}
