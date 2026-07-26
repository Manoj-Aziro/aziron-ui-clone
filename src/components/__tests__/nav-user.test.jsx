import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

import { NavUser } from '../nav-user';

const navigateMock = vi.fn();
const logoutMock = vi.fn();
const sidebarState = { isMobile: false };
const originalLocation = window.location;

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock('@/hooks/use-auth', () => ({
  useAuthActions: () => ({ logout: logoutMock }),
}));

vi.mock('@/components/ui/sidebar', async () => {
  const actual = await vi.importActual('@/components/ui/sidebar');
  return {
    ...actual,
    useSidebar: () => sidebarState,
  };
});

describe('NavUser', () => {
  beforeEach(() => {
    navigateMock.mockClear();
    logoutMock.mockReset();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, assign: vi.fn() },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('renders user details', () => {
    render(
      <MemoryRouter>
        <NavUser user={{ name: 'Jane Doe', email: 'jane@example.com', avatar: '/avatar.png' }} />
      </MemoryRouter>
    );

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });

  it('logs out and redirects on menu action', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <NavUser user={{ name: 'Jane Doe', email: 'jane@example.com', avatar: '/avatar.png' }} />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /jane doe/i }));
    await user.click(await screen.findByText('Log out'));

    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true });
  });

  it('sends visitor staff to the visitor kiosk landing page after logout', async () => {
    const user = userEvent.setup();
    logoutMock.mockReturnValue('http://172.30.62.31:8888/');

    render(
      <MemoryRouter>
        <NavUser user={{ name: 'Jane Doe', email: 'jane@example.com', avatar: '/avatar.png' }} />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /jane doe/i }));
    await user.click(await screen.findByText('Log out'));

    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(window.location.assign).toHaveBeenCalledWith('http://172.30.62.31:8888/');
    expect(navigateMock).not.toHaveBeenCalledWith('/login', { replace: true });
  });

  it('still opens and shows menu actions in mobile mode', async () => {
    const user = userEvent.setup();
    sidebarState.isMobile = true;

    render(
      <MemoryRouter>
        <NavUser user={{ name: 'Jane Doe', email: 'jane@example.com', avatar: '/avatar.png' }} />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /jane doe/i }));
    expect(await screen.findByText('Upgrade to Pro')).toBeInTheDocument();

    sidebarState.isMobile = false;
  });
});
