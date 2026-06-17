import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SidebarLeft } from '../sidebar-left';

const navigateMock = vi.fn();
const logoutMock = vi.fn();
const toastSuccessMock = vi.fn();

const sidebarContext = {
  state: 'expanded',
  isMobile: false,
  setOpen: vi.fn(),
  setOpenMobile: vi.fn(),
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback ?? _key }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => ({
    first_name: 'Jane',
    last_name: 'Doe',
    email: 'jane@example.com',
    role: 'user',
  }),
  useAuthActions: () => ({ logout: logoutMock }),
  isAdminUser: () => false,
  isFinanceUser: () => false,
  isStakeholdersUser: () => false,
  isInterviewAdminUser: () => false,
  isPulseUser: () => false,
}));

vi.mock('@/components/ui/sidebar', () => ({
  Sidebar: ({ children }) => <aside>{children}</aside>,
  SidebarContent: ({ children }) => <div>{children}</div>,
  SidebarFooter: ({ children }) => <footer>{children}</footer>,
  SidebarHeader: ({ children }) => <header>{children}</header>,
  SidebarMenu: ({ children }) => <div>{children}</div>,
  SidebarMenuItem: ({ children }) => <div>{children}</div>,
  SidebarMenuButton: ({ children }) => <button type="button">{children}</button>,
  SidebarRail: () => <div data-testid="sidebar-rail" />,
  useSidebar: () => sidebarContext,
}));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }) => <div>{children}</div>,
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuItem: ({ children, onSelect }) => (
    <button
      type="button"
      onClick={() =>
        onSelect?.({
          preventDefault: vi.fn(),
        })
      }
    >
      {children}
    </button>
  ),
}));

vi.mock('../nav-main', () => ({
  NavMain: () => <div data-testid="nav-main">Nav Main</div>,
}));

vi.mock('../team-switcher', () => ({
  TeamSwitcher: () => <div data-testid="team-switcher">Team Switcher</div>,
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm }) =>
    open ? (
      <div>
        <p>Confirm Dialog Open</p>
        <button type="button" onClick={onConfirm}>
          Confirm Logout
        </button>
      </div>
    ) : null,
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => toastSuccessMock(...args),
  },
}));

describe('SidebarLeft', () => {
  beforeEach(() => {
    navigateMock.mockClear();
    logoutMock.mockClear();
    toastSuccessMock.mockClear();
    sidebarContext.setOpen.mockClear();
  });

  it('renders user details in the footer', () => {
    render(<SidebarLeft />);

    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('confirms sign out and performs logout flow', async () => {
    const user = userEvent.setup();
    render(<SidebarLeft />);

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByText('Confirm Dialog Open')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm Logout' }));

    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(toastSuccessMock).toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith('/login', { replace: true });
  });
});
