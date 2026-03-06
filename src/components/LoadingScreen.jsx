import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

export function LoadingScreen({ message = 'Loading...', className = '', ...props }) {
  return (
    <div
      className={cn(
        'flex min-h-full items-center justify-center flex-col gap-4 bg-transparent',
        className
      )}
      {...props}
    >
      <Spinner variant="circle" size={30} className={cn('text-foreground')} />
      <p className="text-base font-medium">{message}</p>
    </div>
  );
}

LoadingScreen.propTypes = {
  message: PropTypes.string,
  className: PropTypes.string,
  props: PropTypes.object,
};
