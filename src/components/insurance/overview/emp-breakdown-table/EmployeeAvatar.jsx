import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';
import { AVATAR_STYLES } from '../../common/data';

function avatarStyle(id) {
  return AVATAR_STYLES[id % AVATAR_STYLES.length];
}

function initials(name) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function EmployeeAvatar({ id, name, className }) {
  return (
    <div
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none ring-1 ring-border/50',
        avatarStyle(id),
        className
      )}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}

EmployeeAvatar.propTypes = {
  id: PropTypes.number.isRequired,
  name: PropTypes.string.isRequired,
  className: PropTypes.string,
};
