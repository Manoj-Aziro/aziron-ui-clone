import PropTypes from 'prop-types';
import { Button } from '../ui/button';
import { DialogClose, DialogFooter } from '../ui/dialog';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { useDispatch, useSelector } from 'react-redux';
import { tabsList } from './comp/tabs-list';
import { setTabValue } from '@/redux/slices/kHubSlice';

export default function KhFooter({ disabledNext = false, onNextClick, loading = false }) {
  const { isModalOpen: mode } = useSelector((state) => state.kHub);
  const dispatch = useDispatch();
  return (
    <div className="w-full py-5 border-t">
      <DialogFooter className="flex flex-col md:flex-row justify-end px-6">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>

        {mode === FILE_UPLOAD_MODE.ADD && (
          <TabsList
            className={cn(
              'bg-primary text-primary-foreground border-none rounded-md',
              disabledNext && 'opacity-50 cursor-not-allowed',
              !disabledNext && 'hover:opacity-85 cursor-pointer'
            )}
          >
            <TabsTrigger
              value={tabsList[2].val}
              // disabled={disabledNext}
              className="flex items-center justify-center gap-1 disabled:cursor-none disabled:pointer-events-none"
              onClick={() => dispatch(setTabValue(tabsList[2].val))}
            >
              <span>Next</span>

              <ArrowRight size={16} strokeWidth={3} className="mt-0.5" />
            </TabsTrigger>
          </TabsList>
        )}

        {mode === FILE_UPLOAD_MODE.EDIT && (
          <Button type="submit" variant="primary">
            {loading ? 'Updating...' : 'Update Knowledge Hub'}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

KhFooter.propTypes = {
  value: PropTypes.oneOf(['files-list', 'form']).isRequired,
  disabledNext: PropTypes.bool,
  onNextClick: PropTypes.func,
};
