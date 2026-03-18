import PropTypes from 'prop-types';
import { Button } from '../ui/button';
import { DialogClose, DialogFooter } from '../ui/dialog';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function KhFooter({
  value,
  disabledNext = false,
  onNextClick,
  isNextBtnHidden = false,
}) {
  return (
    <div className="w-full py-5 border-t">
      <DialogFooter className="flex flex-col md:flex-row justify-end px-6">
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>

        {!isNextBtnHidden && (
          <TabsList
            className={cn(
              'bg-primary text-primary-foreground border-none rounded-md',
              disabledNext && 'opacity-50 cursor-not-allowed',
              !disabledNext && 'hover:opacity-85 cursor-pointer'
            )}
          >
            <TabsTrigger
              value={value}
              disabled={disabledNext}
              className="flex items-center justify-center gap-1 disabled:cursor-none disabled:pointer-events-none"
              onClick={onNextClick}
            >
              <span>Next</span>

              <ArrowRight size={16} strokeWidth={3} className="mt-0.5" />
            </TabsTrigger>
          </TabsList>
        )}
      </DialogFooter>
    </div>
  );
}

KhFooter.propTypes = {
  value: PropTypes.oneOf(['files-list', 'form']).isRequired,
  disabledNext: PropTypes.bool,
  onNextClick: PropTypes.func,
  isNextBtnHidden: PropTypes.bool,
};
