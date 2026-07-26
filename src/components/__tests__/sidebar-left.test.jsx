import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SidebarLeft } from '../sidebar-left';

const navigateMock = vi.fn();
const logoutMock = vi.fn();
const toastSuccessMock = vi.fn();
const originalLocation = window.location;

const roleFlags = {
  isAdmin: false,
  isFinance: false,
  isStakeholder: false,
  isArAdmin: false,
  isInterviewAdmin: false,
  isPulse: false,
  isSignal: false,
  isSignalAdmin: false,
};

const apiGetMock = vi.fn(() => Promise.resolve({ data: { data: [] } }));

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
  isAdminUser: () => roleFlags.isAdmin,
  isFinanceUser: () => roleFlags.isFinance,
  isStakeholdersUser: () => roleFlags.isStakeholder,
  isArAdmin: () => roleFlags.isArAdmin,
  isInterviewAdminUser: () => roleFlags.isInterviewAdmin,
  isPulseUser: () => roleFlags.isPulse,
  isSignalUser: () => roleFlags.isSignal,
  isSignalAdmin: () => roleFlags.isSignalAdmin,
}));

vi.mock('@/lib/apiClient', () => ({
  default: { get: (...args) => apiGetMock(...args) },
}));

vi.mock('@/components/ui/sidebar', () => ({
  Sidebar: ({ children, className }) => (
    <aside data-testid="sidebar-shell" className={className}>
      {children}
    </aside>
  ),
  SidebarContent: ({ children, ...props }) => (
    <div data-testid="sidebar-content" {...props}>
      {children}
    </div>
  ),
  SidebarFooter: ({ children }) => <footer>{children}</footer>,
  SidebarHeader: ({ children, className }) => <header className={className}>{children}</header>,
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

const flattenTitles = (groups = []) => {
  const titles = [];
  const walk = (items = []) => {
    items.forEach((item) => {
      if (item?.label) titles.push(item.label);
      if (item?.title) titles.push(item.title);
      if (Array.isArray(item?.items)) walk(item.items);
    });
  };
  walk(groups);
  return titles;
};

vi.mock('../nav-main', () => ({
  NavMain: ({ items }) => (
    <div data-testid="nav-main">
      {flattenTitles(items).map((title) => (
        <span key={title}>{title}</span>
      ))}
    </div>
  ),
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
    logoutMock.mockReset();
    toastSuccessMock.mockClear();
    sidebarContext.setOpen.mockClear();
    sidebarContext.setOpenMobile.mockClear();
    sidebarContext.state = 'expanded';
    sidebarContext.isMobile = false;
    roleFlags.isAdmin = false;
    roleFlags.isFinance = false;
    roleFlags.isStakeholder = false;
    roleFlags.isArAdmin = false;
    roleFlags.isInterviewAdmin = false;
    roleFlags.isPulse = false;
    roleFlags.isSignal = false;
    roleFlags.isSignalAdmin = false;
    apiGetMock.mockReset();
    apiGetMock.mockResolvedValue({ data: { data: [] } });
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

  it('sends visitor staff to the visitor kiosk landing page after logout', async () => {
    const user = userEvent.setup();
    logoutMock.mockReturnValue('http://172.30.62.31:8888/');
    render(<SidebarLeft />);

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm Logout' }));

    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(toastSuccessMock).toHaveBeenCalled();
    expect(window.location.assign).toHaveBeenCalledWith('http://172.30.62.31:8888/');
    expect(navigateMock).not.toHaveBeenCalledWith('/login', { replace: true });
  });

  it('navigates to the profile page from the menu', async () => {
    const user = userEvent.setup();
    render(<SidebarLeft />);

    await user.click(screen.getByRole('button', { name: /my profile/i }));
    expect(navigateMock).toHaveBeenCalledWith('/profile');
  });

  it('navigates to settings and closes the sidebar on desktop', async () => {
    const user = userEvent.setup();
    render(<SidebarLeft />);

    await user.click(screen.getByRole('button', { name: /^settings$/i }));
    expect(navigateMock).toHaveBeenCalledWith('/settings');
    expect(sidebarContext.setOpen).toHaveBeenCalledWith(false);
  });

  it('closes the mobile sheet when opening settings on mobile', async () => {
    sidebarContext.isMobile = true;
    const user = userEvent.setup();
    render(<SidebarLeft />);

    await user.click(screen.getByRole('button', { name: /^settings$/i }));
    expect(sidebarContext.setOpenMobile).toHaveBeenCalledWith(false);
  });

  it('closes the mobile sheet when initiating logout on mobile', async () => {
    sidebarContext.isMobile = true;
    const user = userEvent.setup();
    render(<SidebarLeft />);

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(sidebarContext.setOpenMobile).toHaveBeenCalledWith(false);
  });

  it('hides user details when collapsed on desktop', () => {
    sidebarContext.state = 'collapsed';
    render(<SidebarLeft />);

    // Collapsed (and not mobile) hides the email/name block
    expect(screen.queryByText('jane@example.com')).not.toBeInTheDocument();
  });

  it('shows the admin section only for admin users', () => {
    roleFlags.isAdmin = true;
    render(<SidebarLeft />);

    expect(screen.getAllByText('Insurance').length).toBeGreaterThan(0);
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
  });

  it('reserves a stable scrollbar gutter on the content area', () => {
    render(<SidebarLeft />);

    expect(screen.getByTestId('sidebar-content')).toHaveStyle({
      scrollbarGutter: 'stable',
    });
  });

  it('keeps the outer sidebar shell free of layout padding', () => {
    render(<SidebarLeft />);

    expect(screen.getByTestId('sidebar-shell')).not.toHaveClass('p-2');
  });

  it('moves content spacing inside the scroll container', () => {
    render(<SidebarLeft />);

    expect(screen.getByTestId('sidebar-content')).toHaveClass('px-2', 'pb-2');
  });

  it('shows finance/invoice items for finance users', () => {
    roleFlags.isFinance = true;
    render(<SidebarLeft />);

    expect(screen.getByText('Invoice Management')).toBeInTheDocument();
    expect(screen.queryByText('User Management')).not.toBeInTheDocument();
  });

  it('shows invoice user management only for AR admins', () => {
    roleFlags.isFinance = true;
    roleFlags.isArAdmin = true;
    render(<SidebarLeft />);

    expect(screen.getByText('Invoice Management')).toBeInTheDocument();
    expect(screen.getByText('User Management')).toBeInTheDocument();
  });

  it('shows invoice management for stakeholders too', () => {
    roleFlags.isStakeholder = true;
    render(<SidebarLeft />);

    expect(screen.getByText('Invoice Management')).toBeInTheDocument();
  });

  it('keeps hidden talent acquisition items out of the sidebar for interview admins', () => {
    roleFlags.isInterviewAdmin = true;
    render(<SidebarLeft />);

    expect(screen.queryByText('Talent Assurance')).not.toBeInTheDocument();
  });

  it('shows pulse and canvas when an active pulse app is registered for all users', async () => {
    apiGetMock.mockResolvedValue({
      data: {
        data: [{ status: 'active', slug: 'pulse-service', access_mode: 'all_users' }],
      },
    });

    render(<SidebarLeft />);

    expect(await screen.findByText('Pulse')).toBeInTheDocument();
    expect(screen.getByText('Canvas')).toBeInTheDocument();
  });

  it('includes PR Review in the Pulse sidebar navigation', async () => {
    apiGetMock.mockResolvedValue({
      data: {
        data: [{ status: 'active', slug: 'pulse-service', access_mode: 'all_users' }],
      },
    });

    render(<SidebarLeft />);

    expect(await screen.findByText('Pulse')).toBeInTheDocument();
    expect(screen.getByText('PR Review')).toBeInTheDocument();
  });

  it('shows pulse for pulse users when the app is restricted', async () => {
    roleFlags.isPulse = true;
    apiGetMock.mockResolvedValue({
      data: {
        data: [{ status: 'active', route_prefix: '/pulse', access_mode: 'restricted' }],
      },
    });

    render(<SidebarLeft />);

    expect(await screen.findByText('Pulse')).toBeInTheDocument();
  });

  it('shows Integrations to a non-admin Signal user while hiding admin-only tools', async () => {
    roleFlags.isSignal = true;
    apiGetMock.mockResolvedValue({
      data: {
        data: [{ status: 'active', route_prefix: '/signal', access_mode: 'groups_only' }],
      },
    });

    render(<SidebarLeft />);

    expect(await screen.findByText('Signal · AIOps')).toBeInTheDocument();
    expect(screen.getByText('Integrations')).toBeInTheDocument();
    expect(screen.queryByText('Correlation admin')).not.toBeInTheDocument();
    expect(screen.queryByText('Demo lab')).not.toBeInTheDocument();
  });

  it('handles the apps request failing gracefully', async () => {
    apiGetMock.mockRejectedValue(new Error('network error'));

    render(<SidebarLeft />);

    // Pulse is not shown when the registered apps request fails
    expect(screen.queryByText('Pulse')).not.toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('renders with explicitly provided data instead of the translated default', () => {
    const customData = {
      navMain: [
        {
          label: 'CUSTOM',
          items: [{ title: 'Custom Item', url: '/custom', icon: () => null }],
        },
      ],
      user: { name: 'Custom User', email: 'custom@example.com', first_name: 'C', last_name: 'U' },
    };

    render(<SidebarLeft data={customData} />);

    expect(screen.getByText('Custom Item')).toBeInTheDocument();
  });
});
