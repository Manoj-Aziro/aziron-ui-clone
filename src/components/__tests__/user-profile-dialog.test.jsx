import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserProfileDialog } from '../user-profile-dialog';

const fetchUserProfileMock = vi.fn();

const DEFAULT_AUTH_USER = {
  id: 'user-1',
  first_name: 'Jane',
  last_name: 'Doe',
  username: 'janedoe',
  email: 'jane@example.com',
  role: 'admin',
};

let authUser = DEFAULT_AUTH_USER;

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => authUser,
}));

vi.mock('@/services/userService', () => ({
  fetchUserProfile: (...args) => fetchUserProfileMock(...args),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }) => <div>{children}</div>,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children }) => <button type="button">{children}</button>,
  TabsContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <section>{children}</section>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <h3>{children}</h3>,
}));

vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children }) => <div>{children}</div>,
  AvatarFallback: ({ children }) => <span>{children}</span>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: () => <div data-testid="skeleton" />,
}));

describe('UserProfileDialog', () => {
  beforeEach(() => {
    authUser = DEFAULT_AUTH_USER;
    fetchUserProfileMock.mockReset();
  });

  afterEach(() => {
    authUser = DEFAULT_AUTH_USER;
  });

  it('loads and renders profile details when opened', async () => {
    fetchUserProfileMock.mockResolvedValueOnce({
      id: 'user-1',
      first_name: 'John',
      last_name: 'Smith',
      username: 'johnsmith',
      email: 'john@example.com',
      role: 'editor',
    });

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('John Smith')).toBeInTheDocument();
    expect(screen.getAllByText('john@example.com').length).toBeGreaterThan(0);
    expect(fetchUserProfileMock).toHaveBeenCalledWith('user-1');
  });

  it('shows fallback auth user details before profile fetch resolves', () => {
    fetchUserProfileMock.mockReturnValue(new Promise(() => {}));

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getAllByText('jane@example.com').length).toBeGreaterThan(0);
  });

  it('does not fetch the profile when the dialog is closed', () => {
    render(<UserProfileDialog open={false} onOpenChange={vi.fn()} />);

    expect(fetchUserProfileMock).not.toHaveBeenCalled();
  });

  it('shows an error message when the profile fetch rejects', async () => {
    fetchUserProfileMock.mockRejectedValueOnce(new Error('Server down'));

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Server down')).toBeInTheDocument();
  });

  it('shows the default error message when the rejection has no message', async () => {
    fetchUserProfileMock.mockRejectedValueOnce({});

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Unable to load profile')).toBeInTheDocument();
  });

  it('shows a missing-user-id error when the auth user has no id', async () => {
    authUser = { email: 'noid@example.com' };

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(await screen.findByText('Missing user id')).toBeInTheDocument();
    expect(fetchUserProfileMock).not.toHaveBeenCalled();
  });

  it('resolves the user id from alternate id fields (user_id)', async () => {
    authUser = { user_id: 'alt-42', email: 'alt@example.com' };
    fetchUserProfileMock.mockResolvedValueOnce({
      first_name: 'Alt',
      last_name: 'User',
      email: 'alt@example.com',
    });

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    await waitFor(() => {
      expect(fetchUserProfileMock).toHaveBeenCalledWith('alt-42');
    });
  });

  it('falls back to camelCase name fields and the generic User label', async () => {
    authUser = {
      id: 'user-9',
      firstName: '',
      lastName: '',
      userName: '',
      email: '',
    };
    fetchUserProfileMock.mockResolvedValueOnce({ id: 'user-9' });

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    // No name parts -> falls back to "User"
    expect(await screen.findByText('User')).toBeInTheDocument();
  });

  it('uses the username when no first/last name is available', async () => {
    authUser = {
      id: 'user-10',
      user_name: 'just_a_username',
      email: 'u@example.com',
    };
    fetchUserProfileMock.mockReturnValue(new Promise(() => {}));

    render(<UserProfileDialog open onOpenChange={vi.fn()} />);

    expect(screen.getAllByText('just_a_username').length).toBeGreaterThan(0);
  });
});
