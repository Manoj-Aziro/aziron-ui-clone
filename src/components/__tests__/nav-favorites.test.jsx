import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NavFavorites } from '../nav-favorites';

vi.mock('@/components/ui/sidebar', async () => {
  const actual = await vi.importActual('@/components/ui/sidebar');
  return {
    ...actual,
    useSidebar: () => ({ isMobile: false }),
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
});
