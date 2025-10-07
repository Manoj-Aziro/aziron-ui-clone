import robotImage from '@/assets/png/robot.png';
import { ChatGptIcon } from '@/components/icons/chatgpt-icon';

const PROVIDER_AVATARS = {
  openai: {
    type: 'icon',
    component: ChatGptIcon,
    className: 'text-emerald-500',
  },
};

export function getAgentAvatar(agent) {
  const providerKey = agent?.provider?.toLowerCase?.() ?? '';
  const altBase = agent?.name ? `${agent.name} avatar` : 'Agent avatar';
  const providerAvatar = PROVIDER_AVATARS[providerKey];

  if (providerAvatar?.type === 'icon') {
    return {
      type: 'icon',
      Component: providerAvatar.component,
      ariaLabel: agent?.name ? `${agent.name} provider icon` : 'Agent provider icon',
      className: providerAvatar.className,
    };
  }

  if (providerAvatar?.type === 'image' && providerAvatar.src) {
    return {
      type: 'image',
      src: providerAvatar.src,
      alt: altBase,
    };
  }

  return {
    type: 'image',
    src: robotImage,
    alt: altBase,
  };
}

export function getAgentAvatarSrc(agent) {
  const avatar = getAgentAvatar(agent);
  return avatar.type === 'image' ? avatar.src : null;
}

export function getAgentAvatarAlt(agent) {
  const avatar = getAgentAvatar(agent);

  if (avatar.type === 'icon') {
    return avatar.ariaLabel ?? null;
  }

  return avatar.alt;
}
