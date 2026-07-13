import { render, screen } from '@testing-library/react';
import { LifeBuoy, Settings2 } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { NavSecondary } from '../nav-secondary';

describe('NavSecondary', () => {
  it('renders items and badge values', () => {
    render(
      <NavSecondary
        items={[
          { title: 'Settings', url: '/settings', icon: Settings2 },
          { title: 'Support', url: '/support', icon: LifeBuoy, badge: '3' },
        ]}
      />
    );

    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Support' })).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });
});
