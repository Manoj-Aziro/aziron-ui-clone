import { useTheme } from 'next-themes';
import { Spinner } from '@/components/ui/spinner';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

export function LoadingScreen({ message = 'Loading...', className = '', ...props }) {
  const { resolvedTheme } = useTheme();
  const isDark = !!resolvedTheme?.includes('dark');

  return (
    <div
      className={cn(
        'flex min-h-full items-center justify-center flex-col gap-4',
        isDark ? 'bg-black text-white' : 'bg-white text-black',
        className
      )}
      {...props}
    >
      <Spinner variant="circle" size={30} className={isDark ? 'text-white' : 'text-black'} />
      <p className="text-base font-medium">{message}</p>
    </div>
  );
}

LoadingScreen.propTypes = {
  message: PropTypes.string,
  className: PropTypes.string,
  props: PropTypes.object,
};
