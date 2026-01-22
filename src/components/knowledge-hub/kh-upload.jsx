import KhFooter from '@/components/knowledge-hub/kh-footer';
import { handleFileUpload, iconsArr } from '@/components/knowledge-hub/utils';
import { Button } from '@/components/ui/button';
import Text from '@/components/ui/text';
import { DATA_EDIT, MAX_FILE_SIZE_MB, VIEW_KHUB } from '@/constants';
import { cn } from '@/lib/utils';
import { setTabValue } from '@/redux/slices/kHubSlice';
import { CloudUpload, Upload } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { tabsList } from './comp/const';

export function KHubUpload() {
  const dispatch = useDispatch();
  const { tableData, fileValidationError } = useSelector((state) => state.kHub);

  const disabledNext = tableData.length === 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="py-14">
        <main className="md:flex gap-2 ">
          <section className="flex flex-col py-6 px-8 justify-center items-center gap-5 border border-dashed rounded-lg md:min-w-[45%]">
            <CloudUpload size={48} strokeWidth={1.5} />

            <Text className="md:text-xs mb-2">
              Select one or multiple files or drag and drop here (PDF, CSV, TXT, DOC).
              <br />
              Files should not be more than&nbsp;
              {MAX_FILE_SIZE_MB} MB
            </Text>

            <Button variant="az-ring" onClick={handleFileUpload}>
              <Upload />

              <span>Upload file</span>
            </Button>
          </section>

          <div className="flex items-center w-full md:w-fit gap-2 md:flex-col">
            <span className="flex-1 h-px border border-dashed" />

            <Text className="mx-1 md:mx-0">OR</Text>

            <span className="flex-1 h-px border border-dashed" />
          </div>

          <section className="flex flex-wrap gap-2.5 justify-center items-center md:w-full md:max-w-full p-2">
            {iconsArr.map((service) => (
              <Button
                key={service.alt}
                variant="outline"
                className={cn(
                  'bg-transparent size-20 lg:size-24 md:flex-[0_0_calc(33.33%-0.833rem)]'
                )}
              >
                <img src={service.src} alt={service.alt} width={24} height={24} />
              </Button>
            ))}
          </section>
        </main>

        {fileValidationError && (
          <Text className="text-red-600 md:text-xs mt-2">{fileValidationError}</Text>
        )}
      </div>

      <KhFooter
        value="files-list"
        disabledNext={disabledNext}
        onNextClick={() => {
          document.getElementById(VIEW_KHUB).setAttribute(DATA_EDIT, 'add');
          dispatch(setTabValue(tabsList[1].val));
        }}
      />
    </div>
  );
}
