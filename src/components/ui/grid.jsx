import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';

export default function Grid({ children, className = '', ...props }) {
  return (
    <div className={cn('grid', className)} {...props}>
      {children}
    </div>
  );
}

Grid.propTypes = {
  children: PropTypes.node.isRequired,
  className: PropTypes.string,
};
