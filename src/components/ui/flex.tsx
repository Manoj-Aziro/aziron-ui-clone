import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

export default function Flex({ children, className = '', ...props }) {
  return (
    <div className={cn('flex', className)} {...props}>
      {children}
    </div>
  );
}

Flex.propTypes = {
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};
