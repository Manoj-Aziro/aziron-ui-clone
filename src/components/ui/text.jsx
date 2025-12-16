import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

export default function Text({ children, className = '', ...props }) {
  return (
    <p className={cn('text-xs md:text-sm', className)} {...props}>
      {children}
    </p>
  );
}

Text.propTypes = {
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};
