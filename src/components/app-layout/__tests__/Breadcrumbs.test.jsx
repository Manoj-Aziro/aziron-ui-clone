import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import AppBreadcrumbs from '../Breadcrumbs';

describe('AppBreadcrumbs', () => {
  it('returns null when items are missing or empty', () => {
    const { container, rerender } = render(<AppBreadcrumbs />);
    expect(container.firstChild).toBeNull();

    rerender(<AppBreadcrumbs items={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders link, muted text, and current page with separators', () => {
    const items = [
      { title: 'Home', href: '/dashboard' },
      { title: 'Section' },
      { title: 'Current' },
    ];

    const { container } = render(
      <MemoryRouter>
        <AppBreadcrumbs items={items} />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByText('Section')).toBeInTheDocument();
    expect(screen.getByText('Current')).toHaveAttribute('aria-current', 'page');

    const separators = container.querySelectorAll('li[role="presentation"][aria-hidden="true"]');
    expect(separators.length).toBe(2);
  });
});
