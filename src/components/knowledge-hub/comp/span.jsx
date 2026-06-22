import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

export function Span({ children, pos, className, ...props }) {
  return (
    <span
      className={cn(
        'self-start text-xs md:text-sm font-thin',
        pos && 'text-[10px] md:text-xs',
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
Span.propTypes = {
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
  pos: PropTypes.oneOf(['btm']),
};
