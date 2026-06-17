import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import Connectors from '../Connectors';
import Logs from '../Logs';

const tSpy = vi.fn((key, fallback) => fallback ?? `translated:${key}`);
const useTranslationSpy = vi.fn((namespace) => ({ t: tSpy, i18n: { language: namespace } }));

vi.mock('react-i18next', () => ({
  useTranslation: (ns) => useTranslationSpy(ns),
}));

const gitConnectionsSpy = vi.fn(() => Promise.resolve({ connections: [] }));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    gitConnections: () => gitConnectionsSpy(),
  },
}));

describe('Connectors and Logs pages', () => {
  it('renders the connectors page with the GitHub integration card and empty state', async () => {
    render(
      <MemoryRouter>
        <Connectors />
      </MemoryRouter>
    );

    // Loads git connections from the pulse API on mount.
    expect(gitConnectionsSpy).toHaveBeenCalledTimes(1);

    // Static header content.
    expect(screen.getByRole('heading', { name: 'Connectors' })).toBeInTheDocument();
    expect(
      screen.getByText('Integrations that feed Pulse tickets and the autonomous fix agent.')
    ).toBeInTheDocument();

    // Integration cards.
    expect(screen.getByRole('heading', { name: 'GitHub' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jira' })).toBeInTheDocument();
    expect(screen.getByText('Planned')).toBeInTheDocument();

    // "Manage in Pulse" renders a router Link to /pulse (requires Router context).
    expect(screen.getByRole('link', { name: /Manage in Pulse/ })).toHaveAttribute('href', '/pulse');

    // After the async load resolves with no connections, the empty state is shown.
    expect(
      await screen.findByText(
        'No repositories connected yet. Open Pulse → Manage Repos to link a GitHub repository.'
      )
    ).toBeInTheDocument();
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
