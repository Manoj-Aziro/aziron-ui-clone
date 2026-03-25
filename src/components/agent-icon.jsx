import PropTypes from 'prop-types';

import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { cn } from '@/lib/utils';

export const AgentIcon = ({ avatar, className }) => {
  return (
    <Avatar className={cn('h-10 w-10 rounded-lg border p-1', className)}>
      {avatar.type === 'icon' && avatar.icon ? (
        <AvatarImage src={avatar.icon} alt={avatar.alt} className="h-full w-full" />
      ) : (
        <AvatarImage src={avatar.src} alt={avatar.alt} className="h-full w-full object-contain" />
      )}
      <AvatarFallback>{avatar?.alt?.[0]?.toUpperCase() || 'AV'}</AvatarFallback>
    </Avatar>
  );
};

AgentIcon.propTypes = {
  avatar: PropTypes.shape({
    type: PropTypes.string,
    icon: PropTypes.string,
    alt: PropTypes.string,
    src: PropTypes.string,
  }).isRequired,
};
