import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Layout from '../layout';

vi.mock('../sidebar-left', () => ({
  SidebarLeft: () => <aside data-testid="sidebar-left-mock" />,
}));

vi.mock('../theme-toggle', () => ({
  ThemeToggle: () => <button type="button">Theme Toggle</button>,
}));

vi.mock('@/components/ui/sidebar', () => ({
  SidebarProvider: ({ children }) => <div data-testid="sidebar-provider">{children}</div>,
  SidebarInset: ({ children, className }) => <div className={className}>{children}</div>,
}));

describe('Layout', () => {
  it('renders left sidebar, header controls and page content', () => {
    render(
      <Layout>
        <div>Page Content</div>
      </Layout>
    );

    expect(screen.getByTestId('sidebar-left-mock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Theme Toggle' })).toBeInTheDocument();
    expect(screen.getByText('Page Content')).toBeInTheDocument();
  });
});
