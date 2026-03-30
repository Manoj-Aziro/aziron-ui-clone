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

export function KHubUpload() {
  const dispatch = useDispatch();
  const { tableData, fileValidationError, isModalOpen: mode } = useSelector((state) => state.kHub);
  const { t } = useTranslation('knowledgeHub', { keyPrefix: 'upload' });
  return (
    <div className="flex flex-col gap-2 px-6">
      {mode === FILE_UPLOAD_MODE.ADD && (
        <>
          <DialogTitle>Create Knowledge Hub</DialogTitle>
          <DialogDescription>
            Store the files and knowledge your AI agents will use for answering questions,
            reasoning, and workflows.
          </DialogDescription>
        </>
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
                variant="outline"
                className={cn(
                  'bg-transparent size-20 lg:size-28 md:flex-[0_0_calc(33.33%-0.833rem)]'
                )}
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
    </div>
  );
}
