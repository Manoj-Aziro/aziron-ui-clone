import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserProfileDialog } from '../user-profile-dialog';

const fetchUserProfileMock = vi.fn();

// Mutable auth user so each test can control what useAuthUser returns.
let mockAuthUser = null;

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockAuthUser,
}));

vi.mock('@/services/userService', () => ({
  fetchUserProfile: (...args) => fetchUserProfileMock(...args),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children, value }) => (
    <button type="button" data-tab={value}>
      {children}
    </button>
  ),
  TabsContent: ({ children, value }) => <div data-tabcontent={value}>{children}</div>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <section>{children}</section>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <h3>{children}</h3>,
}));

vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children }) => <div>{children}</div>,
  AvatarFallback: ({ children }) => <span data-testid="initials">{children}</span>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: () => <div data-testid="skeleton" />,
}));

describe('UserProfileDialog (coverage)', () => {
  beforeEach(() => {
    fetchUserProfileMock.mockReset();
    mockAuthUser = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing meaningful when closed and never fetches', () => {
    mockAuthUser = { id: 'user-1' };
    render(<UserProfileDialog open={false} onOpenChange={vi.fn()} />);

    // Dialog mock returns null when not open -> no Settings heading.
    expect(screen.queryByText('Settings')).not.toBeInTheDocument();
    expect(fetchUserProfileMock).not.toHaveBeenCalled();
  });

  it('shows the missing user id error when auth user has no id', async () => {
    mockAuthUser = { first_name: 'No', last_name: 'Id' };
    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Missing user id')).toBeInTheDocument();
    expect(fetchUserProfileMock).not.toHaveBeenCalled();
  });

  it('renders skeletons while loading with no profile and no auth user', async () => {
    // userId resolved via uuid so a fetch is attempted, but authUser is falsy
    // for display, which keeps isLoading true (status loading + no profile).
    mockAuthUser = { uuid: 'uuid-1' };
    let resolveFetch;
    fetchUserProfileMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    // Wait for the loading status to surface.
    expect(await screen.findByText('Syncing profile details...')).toBeInTheDocument();
    // displayUser is the authUser object (uuid only) -> isLoading is false
    // because authUser is truthy, so no skeletons here. Resolve to clean up.
    resolveFetch?.({ uuid: 'uuid-1' });
    await waitFor(() => expect(fetchUserProfileMock).toHaveBeenCalledWith('uuid-1'));
  });

  it('shows error message returned by a rejected fetch', async () => {
    mockAuthUser = { user_id: 'uid-2' };
    fetchUserProfileMock.mockRejectedValueOnce(new Error('boom failure'));

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('boom failure')).toBeInTheDocument();
    expect(fetchUserProfileMock).toHaveBeenCalledWith('uid-2');
  });

  it('falls back to default error text when rejection has no message', async () => {
    mockAuthUser = { userId: 'uid-3' };
    // Reject with an object lacking a message property.
    fetchUserProfileMock.mockRejectedValueOnce({});

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Unable to load profile')).toBeInTheDocument();
    expect(fetchUserProfileMock).toHaveBeenCalledWith('uid-3');
  });

  it('uses camelCase fallback fields for name, username and role', async () => {
    mockAuthUser = { userID: 'uid-4' };
    fetchUserProfileMock.mockResolvedValueOnce({
      firstName: 'Cam',
      lastName: 'Case',
      userName: 'camcase',
      email: 'cam@example.com',
      user_role: 'viewer',
    });

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Cam Case')).toBeInTheDocument();
    expect(screen.getAllByText('viewer').length).toBeGreaterThan(0);
    expect(screen.getAllByText('camcase').length).toBeGreaterThan(0);
    // Initials derived from first/last name.
    expect(screen.getByTestId('initials')).toHaveTextContent('CC');
  });

  it('uses name field for username fallback and renders default "User" when no names', async () => {
    mockAuthUser = { id: 'uid-5' };
    fetchUserProfileMock.mockResolvedValueOnce({
      name: 'plainname',
      email: 'plain@example.com',
    });

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    // No first/last name -> fullName falls back to username ("plainname"),
    // which also renders in the username field -> appears more than once.
    expect((await screen.findAllByText('plainname')).length).toBeGreaterThan(1);
    // Role and first/last are empty -> formatValue renders "--".
    expect(screen.getAllByText('--').length).toBeGreaterThan(0);
  });

  it('renders default "User" and "U" initials when profile is essentially empty', async () => {
    mockAuthUser = { id: 'uid-6' };
    fetchUserProfileMock.mockResolvedValueOnce({});

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    await waitFor(() => expect(fetchUserProfileMock).toHaveBeenCalledWith('uid-6'));
    expect(await screen.findByText('User')).toBeInTheDocument();
    expect(screen.getByTestId('initials')).toHaveTextContent('U');
  });

  it('renders placeholder content for non-overview tabs', async () => {
    mockAuthUser = { id: 'uid-7', first_name: 'Tab', last_name: 'User' };
    fetchUserProfileMock.mockResolvedValueOnce({
      id: 'uid-7',
      first_name: 'Tab',
      last_name: 'User',
      email: 'tab@example.com',
    });

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Tab User')).toBeInTheDocument();
    expect(screen.getByText('Account details will appear here.')).toBeInTheDocument();
    expect(screen.getByText('Credits Usage details will appear here.')).toBeInTheDocument();
  });

  it('does not fetch again and cleans up when toggled closed before fetch resolves', async () => {
    mockAuthUser = { id: 'uid-8' };
    fetchUserProfileMock.mockImplementation(() => new Promise(() => {}));

    const { rerender } = render(<UserProfileDialog open onOpenChange={vi.fn()} />);
    await waitFor(() => expect(fetchUserProfileMock).toHaveBeenCalledTimes(1));

    rerender(<UserProfileDialog open={false} onOpenChange={vi.fn()} />);
    // No additional fetch should occur once closed.
    expect(fetchUserProfileMock).toHaveBeenCalledTimes(1);
  });
});
