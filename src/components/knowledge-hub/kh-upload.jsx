import { handleFileUpload, iconsArr } from '@/components/knowledge-hub/utils';
import { Button } from '@/components/ui/button';
import Text from '@/components/ui/text';
import { MAX_FILE_SIZE_MB } from '@/constants';
import { cn } from '@/lib/utils';
import { CloudUpload, Upload } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import DropZone from '../drop-zone';
import { handleInput } from './utils/form-utils';
import { DialogTitle, DialogDescription } from '../ui/dialog';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { useTranslation } from 'react-i18next';
import { useState, useMemo } from 'react';
import KhFooter from './kh-footer';
import EditableInput from './comp/editable-input';
import EditableTextarea from './comp/editable-textarea';
import { FormProvider, useForm } from 'react-hook-form';
import { initDB } from './utils';
import { uploadFiles } from './utils/form-utils';
import apiClient from '@/lib/apiClient';
import { toggleModal, setCloudConnections, setTabValue } from '@/redux/slices/kHubSlice';
import { queryClient } from '@/lib/queryUtils';
import { toast } from 'sonner';
import {
  DB_NAME,
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
  KHUB_RESOURCES,
  STORE_NAME,
} from '@/constants';

export function KHubUpload() {
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'upload' });
  const { t: tEdit } = useTranslation('knowledgeHub', { keyPrefix: 'editList' });
  const {
    tableData,
    fileValidationError,
    isModalOpen: mode,
    resource,
  } = useSelector((state) => state.kHub);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCloudIconClick = async (alt) => {
    if (alt !== 'OneDrive') return;
    try {
      const res = await apiClient.get('/api/v1/app-connections');
      const msConns = (res.data?.connections || []).filter((c) => c.provider === 'microsoft');
      if (msConns.length > 0) {
        dispatch(setCloudConnections(msConns));
        dispatch(setTabValue('cloud-connections'));
      } else {
        const authRes = await apiClient.post('/api/v1/app-connections/microsoft/start');
        window.location.href = authRes.data.auth_url;
      }
    } catch {
      toast.error('Failed to connect to OneDrive');
    }
  };

  // Show name and description fields when editing a hub with no collections or no table data
  // This covers both: initially empty hubs and hubs where all collections were deleted
  const showNameDescFields =
    mode === FILE_UPLOAD_MODE.EDIT &&
    resource &&
    (!resource?.collections?.length || tableData?.length === 0);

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
    setIsSubmitting(true);

    try {
      const db = await initDB(DB_NAME);
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const dataFromStore = await tx.objectStore(STORE_NAME).getAll();
      await tx.done;

      if (dataFromStore.length === 0 && hasChanges === false) {
        throw new Error('No changes detected or no data in IndexedDB, skipping update');
      }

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

      dispatch(toggleModal(false));
      queryClient.invalidateQueries({ queryKey: [KHUB_RESOURCES], refetchType: 'all' });
    } catch (error) {
      console.error('Error updating knowledge hub:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const content = (
    <>
      {mode === FILE_UPLOAD_MODE.ADD && (
        <>
          <DialogTitle>Create Knowledge Hub</DialogTitle>
          <DialogDescription>
            Store the files and knowledge your AI agents will use for answering questions,
            reasoning, and workflows.
          </DialogDescription>
        </>
      )}

      {showNameDescFields && (
        <div className="mb-4">
          <EditableInput
            id="k-h-edit-input"
            name="name"
            placeholder={tEdit('namePlaceholder', 'Enter Knowledge Hub Name')}
          />

          <EditableTextarea
            id="k-h-edit-textarea"
            name="description"
            placeholder={tEdit('descPlaceholder', 'Enter description')}
          />
        </div>
      )}

      <div className="py-14">
        <main className="md:flex gap-2 ">
          <DropZone
            className="flex flex-col py-6 px-8 justify-center items-center gap-5 border border-dashed rounded-lg md:min-w-[45%]"
            onDrop={(e) => handleInput(e, tableData, dispatch)}
          >
            <CloudUpload size={48} strokeWidth={1.5} />

            <Text className="md:text-xs mb-2">
              {t(
                'dragDropText',
                'Select one or multiple files or drag and drop here (PDF, CSV, TXT, DOCX, XLSX).'
              )}
              <br />
              {t('fileSizeLimit', 'Files should not be more than')}&nbsp;
              {MAX_FILE_SIZE_MB} MB
            </Text>

            <Button
              type="button"
              variant="outline"
              onClick={handleFileUpload}
              className="ring-offset-border ring-2 ring-[var(--background)] ring-offset-2 rounded-2xl"
            >
              <Upload />

              <span>{t('uploadFile', 'Upload file')}</span>
            </Button>
          </DropZone>

          <div className="flex items-center w-full md:w-fit gap-2 md:flex-col">
            <span className="flex-1 h-px border border-dashed" />

            <Text className="mx-1 md:mx-0">{t('or', 'OR')}</Text>

            <span className="flex-1 h-px border border-dashed" />
          </div>

          <section className="flex flex-wrap gap-2.5 justify-center items-center md:w-full md:max-w-full p-2">
            {iconsArr.map((service) => (
              <Button
                key={service.alt}
                type="button"
                variant="outline"
                className={cn(
                  'bg-transparent size-20 lg:size-28 md:flex-[0_0_calc(33.33%-0.833rem)]',
                  service.alt !== 'OneDrive' && 'opacity-40 cursor-not-allowed'
                )}
                onClick={() => handleCloudIconClick(service.alt)}
                disabled={service.alt !== 'OneDrive'}
                title={service.alt === 'OneDrive' ? 'Connect OneDrive' : `${service.alt} — coming soon`}
              >
                <img src={service.src} alt={service.alt} width={50} height={50} />
              </Button>
            ))}
          </section>
        </main>

        {fileValidationError && (
          <Text className="text-destructive md:text-xs mt-2">{fileValidationError}</Text>
        )}
      </div>
    </>
  );

  // Wrap in FormProvider when editing an empty hub
  if (showNameDescFields) {
    const loading = isSubmitting;

    return (
      <FormProvider {...methods}>
        <form className="flex flex-col gap-2 px-6" onSubmit={handleSubmit(onSubmit)}>
          {content}
          <KhFooter loading={loading} />
        </form>
      </FormProvider>
    );
  }

  return <div className="flex flex-col gap-2 px-6">{content}</div>;
}
