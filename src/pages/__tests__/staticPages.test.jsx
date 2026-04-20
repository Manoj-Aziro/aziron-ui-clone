import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import NotFound from '../NotFound';
import NotificationSettings from '../NotificationSettings';
import Resources from '../Resources';
import Templates from '../Templates';
import Usage from '../Usage';

vi.mock('react-router-dom', () => ({
  Navigate: ({ to, replace }) => (
    <div data-testid="navigate" data-to={to} data-replace={String(replace)} />
  ),
  Link: ({ to, className, children }) => (
    <a href={to} className={className} data-testid="link-mock">
      {children}
    </a>
  ),
}));

describe('static page routes', () => {
  it('renders notification settings redirect with replace flag', () => {
    render(<NotificationSettings />);

    const navigate = screen.getByTestId('navigate');
    expect(navigate).toHaveAttribute('data-to', '/settings/notification');
    expect(navigate).toHaveAttribute('data-replace', 'true');
  });

  it('renders not found page content and home link', () => {
    render(<NotFound />);

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByText(/temporarily unavailable/i)).toBeInTheDocument();

    const homeLink = screen.getByTestId('link-mock');
    expect(homeLink).toHaveAttribute('href', '/');
    expect(homeLink).toHaveTextContent('Go back home');
  });

  it('renders resources page with heading and placeholder', () => {
    render(<Resources />);

    expect(screen.getByRole('heading', { name: 'Resources' })).toBeInTheDocument();
    expect(screen.getByText(/Centralize documentation, assets, and tooling/i)).toBeInTheDocument();
    expect(screen.getByText(/Placeholder content for the Resources route/i)).toBeInTheDocument();
  });

  it('renders usage page with heading and placeholder', () => {
    render(<Usage />);

    expect(screen.getByRole('heading', { name: 'Usage' })).toBeInTheDocument();
    expect(
      screen.getByText(/Keep track of consumption, quotas, and billing insights/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Placeholder content for the Usage route/i)).toBeInTheDocument();
  });

  it('renders templates page with heading and placeholder', () => {
    render(<Templates />);

    expect(screen.getByRole('heading', { name: 'Templates' })).toBeInTheDocument();
    expect(
      screen.getByText(/Browse reusable building blocks to accelerate new agent and flow creation/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Placeholder content for the Templates route/i)).toBeInTheDocument();
  });
});
