import robotImage from '@/assets/png/robot.png';
import { ChatGptIcon } from '@/components/icons/chatgpt-icon';

export function getAgentAvatar(agent) {
  const providerKey = agent?.provider?.toLowerCase?.() ?? '';
  const altBase = agent?.name ? `${agent.name} avatar` : 'Agent avatar';

  if (agent?.avatar) {
    // Handle cases where it's already prefixed or not
    const base64Prefix = agent.avatar.startsWith('data:')
      ? agent.avatar
      : `data:image/webp;base64,${agent.avatar}`;

    return {
      type: 'base64',
      src: base64Prefix,
      alt: altBase,
    };
  } else {
    return {
      type: 'icon',
      Component: ChatGptIcon,
      ariaLabel: agent?.name ? `${agent.name} provider icon` : 'Agent provider icon',
      className: 'text-emerald-500',
    };
  }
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
