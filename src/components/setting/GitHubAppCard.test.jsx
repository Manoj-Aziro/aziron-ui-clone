import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import GitHubAppCard from '@/components/setting/GitHubAppCard';

vi.mock('@/lib/appConnections', () => ({
  getGitHubAppConfigs: vi.fn(),
  removeGitHubApp: vi.fn(),
  startGitHubAppManifest: vi.fn(),
  submitGitHubAppManifest: vi.fn(),
  fetchGitHubAppRepositories: vi.fn().mockResolvedValue([]),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { getGitHubAppConfigs } from '@/lib/appConnections';

describe('GitHubAppCard (multiple apps)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Create button + empty state when no GitHub Apps exist', async () => {
    getGitHubAppConfigs.mockResolvedValue([]);
    render(<GitHubAppCard />);
    expect(screen.getByRole('button', { name: /Create GitHub App/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/No GitHub Apps yet/i)).toBeInTheDocument());
  });

  it('lists multiple apps; Install shown only for the not-installed one', async () => {
    getGitHubAppConfigs.mockResolvedValue([
      {
        app_id: '111',
        app_name: 'App One',
        app_slug: 'app-one',
        html_url: 'https://github.com/apps/app-one',
        install_url: 'https://github.com/apps/app-one/installations/new',
        installed: true,
      },
      {
        app_id: '222',
        app_name: 'App Two',
        app_slug: 'app-two',
        html_url: 'https://github.com/apps/app-two',
        install_url: 'https://github.com/apps/app-two/installations/new',
        installed: false,
      },
    ]);
    render(<GitHubAppCard />);
    await waitFor(() => expect(screen.getByText('App One')).toBeInTheDocument());
    expect(screen.getByText('App Two')).toBeInTheDocument();
    // The create button is always available (to add another app).
    expect(screen.getByRole('button', { name: /Create GitHub App/i })).toBeInTheDocument();
    // Exactly one Install link — for the not-installed App Two.
    const installLinks = screen.getAllByRole('link', { name: /^Install$/i });
    expect(installLinks).toHaveLength(1);
    expect(installLinks[0]).toHaveAttribute('href', 'https://github.com/apps/app-two/installations/new');
    // Two Remove buttons (one per app).
    expect(screen.getAllByRole('button', { name: /Remove/i })).toHaveLength(2);
  });
});
