import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { UserProfileDialog } from '../user-profile-dialog';

const fetchUserProfileMock = vi.fn();

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => ({
    id: 'user-1',
    first_name: 'Jane',
    last_name: 'Doe',
    username: 'janedoe',
    email: 'jane@example.com',
    role: 'admin',
  }),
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
});
