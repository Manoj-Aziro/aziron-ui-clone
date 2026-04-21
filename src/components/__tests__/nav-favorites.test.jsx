import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NavFavorites } from '../nav-favorites';

const sidebarState = { isMobile: false };

vi.mock('@/components/ui/sidebar', async () => {
  const actual = await vi.importActual('@/components/ui/sidebar');
  return {
    ...actual,
    useSidebar: () => sidebarState,
  };
});

describe('NavFavorites', () => {
  it('renders favorites and default more action', () => {
    render(
      <NavFavorites
        favorites={[
          { name: 'Docs', url: '/docs', emoji: '📄' },
          { name: 'Settings', url: '/settings', emoji: '⚙️' },
        ]}
      />
    );

    expect(screen.getByText('Favorites')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /📄\s*Docs/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /⚙️\s*Settings/ })).toBeInTheDocument();
    expect(screen.getAllByText('More').length).toBeGreaterThan(0);
  });

  it('renders menu content in mobile mode as well', () => {
    sidebarState.isMobile = true;

    render(<NavFavorites favorites={[{ name: 'Docs', url: '/docs', emoji: '📄' }]} />);

    expect(screen.getByRole('link', { name: /📄\s*Docs/ })).toBeInTheDocument();
    sidebarState.isMobile = false;
  });
});
