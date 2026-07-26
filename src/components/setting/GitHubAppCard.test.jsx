import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import GitHubAppCard from '@/components/setting/GitHubAppCard';

vi.mock('@/lib/appConnections', () => ({
  getGitHubAppConfigs: vi.fn(),
  removeGitHubApp: vi.fn(),
  startGitHubAppManifest: vi.fn(),
  submitGitHubAppManifest: vi.fn(),
  fetchGitHubAppRepositories: vi
    .fn()
    .mockResolvedValue({ repositories: [], githubConnectionRequired: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// The card is admin-only. Default to admin so the management UI is exercised; individual tests can
// flip isAdminUser to false to assert non-admins see nothing.
vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: vi.fn(() => ({ role: 'admin', super_user: true })),
  isAdminUser: vi.fn(() => true),
}));

import { isAdminUser } from '@/hooks/use-auth';

import {
  getGitHubAppConfigs,
  startGitHubAppManifest,
  submitGitHubAppManifest,
} from '@/lib/appConnections';

describe('GitHubAppCard (multiple apps)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isAdminUser.mockReturnValue(true); // default each test to an admin view
  });

  it('shows Create button + empty state when no GitHub Apps exist', async () => {
    getGitHubAppConfigs.mockResolvedValue([]);
    render(<GitHubAppCard />);
    expect(screen.getByRole('button', { name: /Create GitHub App/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/No GitHub Apps yet/i)).toBeInTheDocument());
  });

  it('renders nothing for non-admin users (no app management surface)', () => {
    isAdminUser.mockReturnValue(false);
    getGitHubAppConfigs.mockResolvedValue([]);
    const { container } = render(<GitHubAppCard />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: /Create GitHub App/i })).not.toBeInTheDocument();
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
    expect(installLinks[0]).toHaveAttribute(
      'href',
      'https://github.com/apps/app-two/installations/new'
    );
    // Two Remove buttons (one per app).
    expect(screen.getAllByRole('button', { name: /Remove/i })).toHaveLength(2);
  });

  it('clears the stuck loading spinner when the page is restored from bfcache after Back', async () => {
    getGitHubAppConfigs.mockResolvedValue([]);
    startGitHubAppManifest.mockResolvedValue({ post_url: 'https://github.com', manifest: {} });
    // submitGitHubAppManifest normally does a full-page navigation; here it just never resolves
    // the click handler's promise chain, mirroring the browser leaving the page mid-navigation.
    submitGitHubAppManifest.mockImplementation(() => {});

    render(<GitHubAppCard />);
    await waitFor(() => expect(screen.getByText(/No GitHub Apps yet/i)).toBeInTheDocument());

    const createButton = screen.getByRole('button', { name: /Create GitHub App/i });
    fireEvent.click(createButton);

    await waitFor(() => expect(createButton).toBeDisabled());

    // Simulate the browser restoring this page from bfcache after the user hits Back from
    // github.com — the frozen `busy: true` state must not survive that.
    getGitHubAppConfigs.mockClear();
    const pageShowEvent = new Event('pageshow');
    pageShowEvent.persisted = true;
    fireEvent(window, pageShowEvent);

    await waitFor(() => expect(createButton).not.toBeDisabled());
    expect(getGitHubAppConfigs).toHaveBeenCalled();
  });
});
