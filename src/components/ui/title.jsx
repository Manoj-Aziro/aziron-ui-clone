import { cn } from '@/lib/utils';
import { PropTypes } from 'prop-types';

export function Title({ slot = 'h4', children, className = '' }) {
  const Slot = slot;

  return (
    <Slot
      className={cn(
        'font-semibold',
        className,
        slot === 'h1' && 'text-4xl sm:text-5xl lg:text-6xl',
        slot === 'h2' && 'text-3xl sm:text-4xl lg:text-5xl',
        slot === 'h3' && 'text-2xl sm:text-3xl lg:text-4xl',
        slot === 'h4' && 'text-xl md:text-az-2xl lg:text-2xl'
      )}
    >
      {children}
    </Slot>
  );
}
Title.propTypes = {
  slot: PropTypes.oneOf(['h1', 'h2', 'h3', 'h4']),
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};
