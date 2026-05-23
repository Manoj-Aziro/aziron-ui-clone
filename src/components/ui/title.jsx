import { cn } from '@/lib/utils';
import { PropTypes } from 'prop-types';
import { cva } from 'class-variance-authority';

const titleVariants = cva('font-bold transition-all duration-300', {
  variants: {
    slot: {
      h1: 'text-[clamp(1.25rem,2vw+0.5rem,1.5rem)]',
      h6: 'text-sm font-semibold text-forground',
    },
  },
});

export function Title({ slot = 'h1', children, className = '', ...props }) {
  const Slot = slot;

  return (
    <Slot className={cn(titleVariants({ slot }), className)} {...props}>
      {children}
    </Slot>
  );
}

Title.propTypes = {
  slot: PropTypes.oneOf(['h1', 'h6']),
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};
