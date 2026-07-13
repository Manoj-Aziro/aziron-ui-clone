import oneDriveIcon from '@/assets/svg/onedrive-icon.svg';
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
import { startMicrosoftConnection } from '@/lib/appConnections';
import { setSelectedConnection, toggleModal } from '@/redux/slices/kHubSlice';
import { Cloud, Paperclip } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import { DialogDescription, DialogTitle } from '../ui/dialog';
import Flex from '../ui/flex';
import EditableInput from './comp/editable-input';
import EditableTextarea from './comp/editable-textarea';
import FileListHeader from './comp/files-list-header';
import FilesListTable from './files-list-table';
import KhFooter from './kh-footer';
import KhOneDriveFilePicker from './KhOneDriveFilePicker';
import { initDB, formatToDDMMYYYY } from './utils';
import { uploadFiles } from './utils/form-utils';
import { queryClient } from '@/lib/queryUtils';
import { useTranslation } from 'react-i18next';

export default function EditList() {
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'editList' });
  const {
    resource,
    tableData,
    isLoading: reduxLoading,
    isModalOpen: mode,
    selectedConnection,
    cloudConnections,
  } = useSelector((state) => state.kHub);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editView, setEditView] = useState('attached'); // 'attached' | 'cloud'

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

          {/* Inner view toggle — only in edit mode */}
          {mode === FILE_UPLOAD_MODE.EDIT && (
            <div className="flex gap-1 p-1 bg-muted rounded-lg w-fit mb-1">
              <button
                type="button"
                onClick={() => setEditView('attached')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  editView === 'attached'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Paperclip className="h-3.5 w-3.5" />
                Attached Files
                {tableData.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-primary/10 text-primary rounded-full">
                    {tableData.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setEditView('cloud')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  editView === 'cloud'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                Add from Cloud
              </button>
            </div>
          )}

          {/* Attached files view */}
          {(mode === FILE_UPLOAD_MODE.ADD || editView === 'attached') && (
            <>
              <FileListHeader />
              <FilesListTable />
            </>
          )}

          {/* Cloud file picker view — only in edit mode */}
          {mode === FILE_UPLOAD_MODE.EDIT && editView === 'cloud' && (
            <CloudAddView
              selectedConnection={selectedConnection}
              cloudConnections={cloudConnections}
              dispatch={dispatch}
              onSuccess={() => setEditView('attached')}
            />
          )}

          <KhFooter loading={loading} />
        </form>
      </FormProvider>
    </Flex>
  );
}

function CloudAddView({ selectedConnection, cloudConnections, dispatch, onSuccess }) {
  const handleConnectNew = async () => {
    try {
      window.location.href = await startMicrosoftConnection();
    } catch {
      toast.error('Failed to start OneDrive connection');
    }
  };

  const handleSelectConnection = async (conn) => {
    dispatch(setSelectedConnection(conn));
  };

  // No connection selected yet — show connection picker
  if (!selectedConnection) {
    return (
      <div className="flex flex-col gap-3 py-2">
        <p className="text-xs text-muted-foreground">
          Choose an OneDrive connection to browse files:
        </p>
        {cloudConnections.length > 0 ? (
          <div className="flex flex-col gap-2">
            {cloudConnections.map((conn) => (
              <button
                key={conn.id}
                type="button"
                onClick={() => handleSelectConnection(conn)}
                className="flex items-center gap-3 p-3 rounded-lg border border-border hover:border-primary/50 hover:bg-muted/50 transition-colors text-left"
              >
                <img src={oneDriveIcon} alt="OneDrive" className="h-8 w-8 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{conn.account_email}</p>
                  <p className="text-xs text-muted-foreground">
                    Connected {formatToDDMMYYYY(conn.created_at)}
                  </p>
                </div>
                <span className="text-xs text-primary font-medium shrink-0">Select →</span>
              </button>
            ))}
            <button
              type="button"
              onClick={handleConnectNew}
              className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground border border-dashed border-border rounded-lg transition-colors"
            >
              <Cloud className="h-3.5 w-3.5" /> + Connect another OneDrive account
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <img src={oneDriveIcon} alt="OneDrive" className="h-12 w-12 opacity-60" />
            <p className="text-sm text-muted-foreground">No OneDrive connections yet</p>
            <button
              type="button"
              onClick={handleConnectNew}
              className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
            >
              Connect OneDrive
            </button>
          </div>
        )}
      </div>
    );
  }

  // Connection selected — show full file picker
  return (
    <div className="flex flex-col gap-2 -mx-1">
      {/* Connection bar */}
      <div className="flex items-center gap-2 px-1 pb-1 border-b">
        <img src={oneDriveIcon} alt="OneDrive" className="h-5 w-5 shrink-0" />
        <span className="text-xs font-medium flex-1 truncate">
          {selectedConnection.account_email}
        </span>
        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground underline"
          onClick={() => dispatch(setSelectedConnection(null))}
        >
          Change
        </button>
      </div>
      <KhOneDriveFilePicker onSuccess={onSuccess} />
    </div>
  );
}
