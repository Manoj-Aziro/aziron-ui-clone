import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { cva } from 'class-variance-authority';

const textVariants = cva('', {
  variants: {
    variant: {
      default: 'text-xs md:text-sm',
      muted: 'text-xs md:text-sm text-muted-foreground',
      small: 'text-xs',
      body: 'text-sm md:text-base',
      large: 'text-base md:text-lg',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export default function Text({
  children,
  className = '',
  variant,
  ...props
}) {
  return (
    <p className={cn(textVariants({ variant }), className)} {...props}>
      {children}
    </p>
  );
}

Text.propTypes = {
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
  variant: PropTypes.oneOf([
    'default',
    'muted',
    'small',
    'body',
    'large',
  ]),
};
