import * as React from 'react';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

const Progress = React.forwardRef(({ className, value, status = 'default', ...props }, ref) => {
  // Determine color based on status
  const getIndicatorColor = () => {
    switch (status) {
      case 'uploading':
        return 'bg-blue-500';
      case 'completed':
        return 'bg-green-500';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-primary';
    }
  };

  return (
    <ProgressPrimitive.Root
      ref={ref}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-primary/20', className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn('h-full w-full flex-1 transition-all', getIndicatorColor())}
        style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  );
});
Progress.displayName = ProgressPrimitive.Root.displayName;

Progress.propTypes = {
  className: PropTypes.string,
  value: PropTypes.number,
  status: PropTypes.oneOf(['default', 'uploading', 'completed', 'error']),
};

export { Progress };
