import { cn } from '@/lib/utils';
import { PropTypes } from 'prop-types';
import { cva } from 'class-variance-authority';

const titleVariants = cva('font-semibold transition-all duration-300', {
  variants: {
    slot: {
      h1: 'text-[clamp(1rem,0.5rem+1.25vw,1.25rem)] font-bold',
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
  slot: PropTypes.oneOf(['h1', 'h2', 'h3', 'h4']),
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};
