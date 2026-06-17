import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Connectors from '../Connectors';

const mocks = vi.hoisted(() => ({
  gitConnections: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...rest }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    gitConnections: (...args) => mocks.gitConnections(...args),
  },
}));

describe('Connectors page (data states)', () => {
  beforeEach(() => {
    mocks.gitConnections.mockReset();
  });

  it('renders connected repositories with fix/review badges and external link', async () => {
    mocks.gitConnections.mockResolvedValue({
      connections: [
        {
          id: 'c1',
          repo_full_name: 'acme/widgets',
          provider: 'github',
          default_branch: 'main',
          fix_enabled: true,
          review_enabled: true,
        },
        {
          id: 'c2',
          repo_full_name: '',
          provider: 'github',
          fix_enabled: false,
          review_enabled: false,
        },
      ],
    });

    render(<Connectors />);

    await waitFor(() => {
      expect(screen.getByText('acme/widgets')).toBeInTheDocument();
    });
    expect(screen.getByText('fix')).toBeInTheDocument();
    expect(screen.getByText('review')).toBeInTheDocument();
    const externalLink = screen.getByRole('link', { name: '' });
    expect(externalLink).toHaveAttribute('href', 'https://github.com/acme/widgets');
  });

  it('shows the empty state when there are no connections', async () => {
    mocks.gitConnections.mockResolvedValue({ connections: [] });

    render(<Connectors />);

    await waitFor(() => {
      expect(
        screen.getByText(/No repositories connected yet/)
      ).toBeInTheDocument();
    });
  });

  it('falls back to an empty list when the request fails', async () => {
    mocks.gitConnections.mockRejectedValue(new Error('network down'));

    render(<Connectors />);

    await waitFor(() => {
      expect(
        screen.getByText(/No repositories connected yet/)
      ).toBeInTheDocument();
    });
  });
});
