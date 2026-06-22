import PropTypes from 'prop-types';
import { Button } from '../ui/button';
import { DialogClose, DialogFooter } from '../ui/dialog';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { useDispatch, useSelector } from 'react-redux';
import { tabsList } from './comp/tab-config';
import { setTabValue } from '@/redux/slices/kHubSlice';
import { useTranslation } from 'react-i18next';

export default function KhFooter({ disabledNext = false, loading = false, hideNext = false }) {
  const { isModalOpen: mode } = useSelector((state) => state.kHub);
  const dispatch = useDispatch();
  const { t } = useTranslation('knowledgeHub');
  const tForm = (key, fallback) => t(`form.${key}`, fallback);
  const tEdit = (key, fallback) => t(`editList.${key}`, fallback);

  return (
    <div className="w-full py-5 border-t">
      <DialogFooter className="flex flex-col md:flex-row justify-end px-6">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {tForm('cancel', 'Cancel')}
          </Button>
        </DialogClose>

        {mode === FILE_UPLOAD_MODE.ADD && !hideNext && (
          <TabsList
            className={cn(
              'bg-primary text-primary-foreground border-none rounded-md',
              disabledNext && 'opacity-50 cursor-not-allowed',
              !disabledNext && 'hover:opacity-85 cursor-pointer'
            )}
          >
            <TabsTrigger
              data-testid="khfooter-next"
              value={tabsList[2].val}
              // disabled={disabledNext}
              className="flex items-center justify-center gap-1 disabled:cursor-none disabled:pointer-events-none"
              onClick={() => dispatch(setTabValue(tabsList[2].val))}
            >
              <span>{tForm('next', 'Next')}</span>

              <ArrowRight size={16} strokeWidth={3} className="mt-0.5" />
            </TabsTrigger>
          </TabsList>
        )}

        {mode === FILE_UPLOAD_MODE.EDIT && (
          <Button type="submit" variant="primary">
            {loading
              ? tForm('updating', 'Updating...')
              : tEdit('updateButton', 'Update Knowledge Hub')}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

KhFooter.propTypes = {
  value: PropTypes.oneOf(['files-list', 'form']).isRequired,
  disabledNext: PropTypes.bool,
  hideNext: PropTypes.bool,
};
