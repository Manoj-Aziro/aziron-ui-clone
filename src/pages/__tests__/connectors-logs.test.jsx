import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Connectors from '../Connectors';
import Logs from '../Logs';

const tSpy = vi.fn((key, fallback) => fallback ?? `translated:${key}`);
const useTranslationSpy = vi.fn((namespace) => ({ t: tSpy, i18n: { language: namespace } }));

vi.mock('react-i18next', () => ({
  useTranslation: (ns) => useTranslationSpy(ns),
}));

// Connectors now renders a react-router <Link> and fetches git connections on
// mount. Stub the Link so it renders without a Router context, and stub the
// pulse API so the effect resolves to an empty connection list.
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...rest }) => (
    <a href={to} data-testid="link-mock" {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    gitConnections: vi.fn(() => Promise.resolve({ connections: [] })),
  },
}));

describe('Connectors and Logs pages', () => {
  it('renders connectors content with the GitHub integration panel', () => {
    render(<Connectors />);

    expect(screen.getByRole('heading', { name: 'Connectors' })).toBeInTheDocument();
    expect(
      screen.getByText('Integrations that feed Pulse tickets and the autonomous fix agent.')
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'GitHub' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Connected repositories provide code context, issue sync, and PR creation.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Manage in Pulse')).toBeInTheDocument();
    expect(screen.getByText('Loading connections…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jira' })).toBeInTheDocument();
  });

  it('renders logs content with translated keys and logs namespace', () => {
    render(<Logs />);

    expect(useTranslationSpy).toHaveBeenCalledWith('logs');
    expect(screen.getByRole('heading', { name: 'translated:title' })).toBeInTheDocument();
    expect(screen.getByText('translated:subtitle')).toBeInTheDocument();
    expect(screen.getByText('translated:placeholderContent')).toBeInTheDocument();

    expect(tSpy).toHaveBeenCalledWith('title');
    expect(tSpy).toHaveBeenCalledWith('subtitle');
    expect(tSpy).toHaveBeenCalledWith('placeholderContent');
  });
});
