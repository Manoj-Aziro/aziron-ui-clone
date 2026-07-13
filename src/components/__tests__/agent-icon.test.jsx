import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AgentIcon } from '../agent-icon';

vi.mock('../ui/avatar', () => ({
  Avatar: ({ children }) => <div>{children}</div>,
  AvatarImage: ({ src, alt }) => <img src={src} alt={alt} />,
  AvatarFallback: ({ children }) => <span>{children}</span>,
}));

describe('AgentIcon', () => {
  it('renders icon avatar image when type is icon', () => {
    render(
      <AgentIcon
        avatar={{
          type: 'icon',
          icon: '/bot.svg',
          alt: 'Bot Agent',
          src: '/fallback.png',
        }}
      />
    );

    expect(screen.getByRole('img', { name: 'Bot Agent' })).toHaveAttribute('src', '/bot.svg');
  });

  it('renders src image when avatar type is not icon', () => {
    render(
      <AgentIcon
        avatar={{
          type: 'image',
          src: '/avatar.png',
          alt: 'Agent Avatar',
        }}
      />
    );

    expect(screen.getByRole('img', { name: 'Agent Avatar' })).toHaveAttribute('src', '/avatar.png');
  });

  it('falls back to src when type is icon but icon URL is missing', () => {
    render(
      <AgentIcon
        avatar={{
          type: 'icon',
          src: '/fallback.png',
          alt: 'Fallback Agent',
        }}
      />
    );

    expect(screen.getByRole('img', { name: 'Fallback Agent' })).toHaveAttribute(
      'src',
      '/fallback.png'
    );
  });

  it('renders fallback text when alt is missing', () => {
    render(
      <AgentIcon
        avatar={{
          type: 'image',
          src: '/avatar.png',
        }}
      />
    );

    expect(screen.getByText('AV')).toBeInTheDocument();
  });

  it('renders fallback text with first letter of alt', () => {
    render(
      <AgentIcon
        avatar={{
          type: 'image',
          src: '/avatar.png',
          alt: 'John Doe',
        }}
      />
    );

    expect(screen.getByText('J')).toBeInTheDocument();
  });
});
