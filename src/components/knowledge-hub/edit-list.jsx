import {
  DB_NAME,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
  KHUB_RESOURCES,
  STORE_NAME,
} from '@/constants';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import apiClient from '@/lib/apiClient';
import { toggleModal } from '@/redux/slices/kHubSlice';
import { useMemo, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useDispatch, useSelector } from 'react-redux';
import { DialogDescription, DialogTitle } from '../ui/dialog';
import Flex from '../ui/flex';
import EditableInput from './comp/editable-input';
import EditableTextarea from './comp/editable-textarea';
import FileListHeader from './comp/files-list-header';
import FilesListTable from './files-list-table';
import KhFooter from './kh-footer';
import { initDB } from './utils';
import { uploadFiles } from './utils/form-utils';
import { queryClient } from '@/lib/queryUtils';
import { useTranslation } from 'react-i18next';

export default function EditList() {
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'editList' });
  const {
    resource,
    isLoading: reduxLoading,
    isModalOpen: mode,
  } = useSelector((state) => state.kHub);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const methods = useForm({
    defaultValues: {
      name: resource?.name || '',
      description: resource?.description || '',
    },
  });

  const { handleSubmit, watch } = methods;

  // Watch current form values
  const currentValues = watch();

  // Check if data has changed
  const hasChanges = useMemo(() => {
    if (!resource) return false;

    return (
      currentValues.name !== resource.name || currentValues.description !== resource.description
    );
  }, [currentValues, resource]);

  const onSubmit = async (data) => {
    // Check if data has changed before submitting

    setIsSubmitting(true);

    try {
      const db = await initDB(DB_NAME);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const dataFromStore = await tx.objectStore(STORE_NAME).getAll();
      await tx.done;

      if (dataFromStore.length === 0 && hasChanges === false) {
        throw new Error('No changes detected or no data in IndexedDB, skipping update');
      }

      // TODO: fix metadata fields and values
      await apiClient.put(`/api/v1/vectordb/${resource.id}`, {
        name: data.name,
        description: data.description,
        metadata: {
          project: '',
          environment: '',
          last_modified_by: '',
          version: '2.0',
          tags: ['production', 'nlp', 'search'],
        },
      });

      if (dataFromStore.length > 0) {
        const upldFrm = new FormData();
        const collection = resource.collection_name ?? resource.collection;
        const dbId = resource.id;

        upldFrm.append('collection_name', collection);
        upldFrm.append('embedding_provider', DEFAULT_EMBEDDING_PROVIDER);
        upldFrm.append('embedding_model', DEFAULT_EMBEDDING_MODEL);
        upldFrm.append('chunk_size', String(DEFAULT_CHUNK_SIZE));
        upldFrm.append('chunk_overlap', String(DEFAULT_CHUNK_OVERLAP));

        for (const file of dataFromStore) {
          upldFrm.append('files', file);
        }
        await uploadFiles(upldFrm, dbId);
      }

      // Here you would dispatch your update action or make an API call
      // await dispatch(updateResource({ id: resource.id, ...data }));
      queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
      dispatch(toggleModal(null));
    } catch (error) {
      console.error('Failed to update Knowledge Hub:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const loading = isSubmitting || reduxLoading;

  return (
    <Flex className="flex-col gap-2">
      <FormProvider {...methods}>
        <form className="flex flex-col gap-2" onSubmit={handleSubmit(onSubmit)}>
          {mode === FILE_UPLOAD_MODE.ADD && (
            <>
              <DialogTitle>{t('title', 'Create Knowledge Hub')}</DialogTitle>

              <DialogDescription>
                {t(
                  'description',
                  'Store the files and knowledge your AI agents will use for answering questions, reasoning, and workflows.'
                )}
              </DialogDescription>
            </>
          )}

          {mode === FILE_UPLOAD_MODE.EDIT && (
            <div>
              <EditableInput
                id="k-h-edit-input"
                name="name"
                placeholder={t('namePlaceholder', 'Enter Knowledge Hub Name')}
              />

              <EditableTextarea
                id="k-h-edit-textarea"
                name="description"
                placeholder={t('descPlaceholder', 'Enter description')}
              />
            </div>
          )}

          <FileListHeader />

          <FilesListTable />

          <KhFooter loading={loading} />
        </form>
      </FormProvider>
    </Flex>
  );
}
