import PropTypes from 'prop-types';

import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';

export const AgentIcon = ({ avatar }) => {
  return (
    <Avatar className="h-10 w-10 rounded-lg border-none">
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
