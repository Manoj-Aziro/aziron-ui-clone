import {
  ingestCloudFiles,
  setTabValue,
} from '@/redux/slices/kHubSlice';
import {
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  DEFAULT_EMBEDDING_MODEL,
  DEFAULT_EMBEDDING_PROVIDER,
} from '@/constants';
import { ArrowLeft, Check } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '../ui/button';
import { DialogClose, DialogFooter } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import Text from '../ui/text';
import { Textarea } from '../ui/textarea';
import { tabsList } from './comp/tabs-list';
import { handleSubmit } from './utils/form-utils';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { useTranslation } from 'react-i18next';

export default function KhubForm() {
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'form' });
  const {
    tableData,
    resource,
    isLoading,
    isModalOpen: mode,
    tabValue,
    previousTab,
    selectedCloudItems,
    selectedConnection,
  } = useSelector((state) => state.kHub);

  const [formErrors, setFormErrors] = useState({
    nameErr: '',
    descErr: '',
  });

  const handleFormSubmit = async (e) => {
    const dbId = await handleSubmit(e, tableData, dispatch, setFormErrors, resource);
    // After creating a new hub (ADD mode), ingest any pending cloud-selected files.
    if (dbId && selectedCloudItems?.length > 0 && selectedConnection?.id) {
      try {
        await dispatch(
          ingestCloudFiles({
            vectorDBId: dbId,
            connectionId: selectedConnection.id,
            items: selectedCloudItems,
            config: {
              collection_strategy: 'separate',
              embedding_provider: DEFAULT_EMBEDDING_PROVIDER,
              embedding_model: DEFAULT_EMBEDDING_MODEL,
              chunk_size: DEFAULT_CHUNK_SIZE,
              chunk_overlap: DEFAULT_CHUNK_OVERLAP,
            },
          })
        ).unwrap();
      } catch {
        // Ingest failure is non-fatal — hub was already created successfully.
      }
    }
  };

  return (
    <div>
      <form
        onSubmit={handleFormSubmit}
        className="flex flex-col gap-2"
      >
        <Label htmlFor="k-h-name" className="block text-left">
          {t('nameLabel', 'Knowledge Hub Name')}
        </Label>

        <Input
          id="k-h-name"
          type="text"
          placeholder={t('namePlaceholder', 'Enter Knowledge Hub Name')}
          name="k-h-name"
          defaultValue={resource?.name || ''}
          isError={formErrors.nameErr}
          data-testid="khub-form-name"
        />

        {formErrors.nameErr && <Text className="text-destructive">{formErrors.nameErr}</Text>}

        <Textarea
          name="k-h-description"
          className="w-full px-3 py-2 h-52 border border-border rounded-md focus:outline-none"
          defaultValue={resource?.description || ''}
          data-testid="khub-form-description"
        ></Textarea>

        {formErrors.descErr && <Text className="text-destructive">{formErrors.descErr}</Text>}

        <DialogFooter className="flex flex-col md:flex-row justify-end">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              {t('cancel', 'Cancel')}
            </Button>
          </DialogClose>

          <Button
            variant="outline"
            type="button"
            className="flex items-center justify-center gap-1"
            onClick={() => {
              if (previousTab) {
                dispatch(setTabValue(previousTab));
              } else {
                const currentTabIndex = tabsList.findIndex((tab) => tab.val === tabValue);
                const previousTabIndex = currentTabIndex > 0 ? currentTabIndex - 1 : 0;
                dispatch(setTabValue(tabsList[previousTabIndex].val));
              }
            }}
          >
            <ArrowLeft size={16} strokeWidth={3} className="mt-0.5" />

            <span>{t('back', 'Back')}</span>
          </Button>

          <Button
            data-testid="khub-form-submit"
            disabled={isLoading}
            type="submit"
            variant="primary"
          >
            {isLoading ? (
              <>
                <Check size={16} strokeWidth={3} className="mt-0.5" />

                <span>
                  {mode === FILE_UPLOAD_MODE.ADD
                    ? t('creating', 'Creating...')
                    : t('updating', 'Updating...')}
                </span>
              </>
            ) : (
              <>
                <Check size={16} strokeWidth={3} className="mt-0.5" />

                <span>
                  {mode === FILE_UPLOAD_MODE.ADD ? t('create', 'Create') : t('update', 'Update')}
                </span>
              </>
            )}
          </Button>
        </DialogFooter>
      </form>
    </div>
  );
}
