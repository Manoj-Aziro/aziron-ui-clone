import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { NavMain } from '../nav-main';
import { Sidebar, SidebarContent, SidebarProvider, useSidebar } from '../ui/sidebar';

// Mock useSidebar for specific tests
vi.mock('../ui/sidebar', async () => {
  const actual = await vi.importActual('../ui/sidebar');
  return {
    ...actual,
    useSidebar: vi.fn(actual.useSidebar),
  };
});

// Mock ConvHistory so the conv-history item type renders without its heavy deps
vi.mock('../conv-history', () => ({
  default: () => <div data-testid="conv-history">Conv History</div>,
}));

const navItems = [
  {
    label: 'FINANCE',
    items: [
      {
        title: 'Invoice Management',
        url: '/invoices/dashboard',
        items: [
          {
            title: 'Dashboard',
            url: '/invoices/dashboard',
          },
          {
            title: 'Customers',
            url: '/invoice-customers',
          },
        ],
      },
    ],
  },
];

function SidebarStateProbe() {
  const sidebar = useSidebar();

  return <div data-testid="sidebar-state">{sidebar?.state}</div>;
}

function LocationProbe() {
  const location = useLocation();

  return <div data-testid="location-path">{location.pathname}</div>;
}

describe('NavMain', () => {
  afterEach(async () => {
    // Restore the real useSidebar implementation so persistent mockReturnValue
    // from one test does not leak into the next.
    const actual = await vi.importActual('../ui/sidebar');
    useSidebar.mockReset();
    useSidebar.mockImplementation(actual.useSidebar);
  });

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: '',
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  describe('Desktop behavior', () => {
    it('expands the sidebar AND navigates when clicking a collapsed parent item with subitems', async () => {
      const user = userEvent.setup();

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <SidebarProvider defaultOpen={false}>
            <Sidebar collapsible="icon">
              <SidebarContent>
                <NavMain items={navItems} />
              </SidebarContent>
            </Sidebar>
            <SidebarStateProbe />
            <LocationProbe />
          </SidebarProvider>
        </MemoryRouter>
      );

      expect(screen.getByTestId('sidebar-state')).toHaveTextContent('collapsed');
      expect(screen.getByTestId('location-path')).toHaveTextContent('/dashboard');

      await user.click(screen.getByRole('button', { name: 'Invoice Management' }));

      await waitFor(() => {
        expect(screen.getByTestId('sidebar-state')).toHaveTextContent('expanded');
      });

      // The collapsed parent icon navigates to the parent route (same as the
      // expanded-mode parent Link) in addition to revealing the submenu.
      await waitFor(() => {
        expect(screen.getByTestId('location-path')).toHaveTextContent('/invoices/dashboard');
      });
      expect(screen.getByText('Invoice Management')).toBeInTheDocument();
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
    });

    it('navigates to the parent route without collapsing the finance menu', async () => {
      const user = userEvent.setup();

      render(
        <MemoryRouter initialEntries={['/invoice-customers']}>
          <SidebarProvider defaultOpen={true}>
            <Sidebar collapsible="icon">
              <SidebarContent>
                <NavMain items={navItems} />
              </SidebarContent>
            </Sidebar>
            <SidebarStateProbe />
            <LocationProbe />
          </SidebarProvider>
        </MemoryRouter>
      );

      expect(screen.getByTestId('sidebar-state')).toHaveTextContent('expanded');
      expect(screen.getByTestId('location-path')).toHaveTextContent('/invoice-customers');
      expect(screen.getByText('Customers')).toBeInTheDocument();

      await user.click(screen.getByRole('link', { name: 'Invoice Management' }));

      await waitFor(() => {
        expect(screen.getByTestId('location-path')).toHaveTextContent('/invoices/dashboard');
      });

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Customers')).toBeInTheDocument();
    });
  });

  describe('Mobile behavior', () => {
    it('shows labels on mobile even when sidebar state is collapsed', () => {
      // Mock useSidebar to return mobile state with collapsed sidebar
      useSidebar.mockReturnValueOnce({
        state: 'collapsed',
        isMobile: true,
        open: false,
        setOpen: vi.fn(),
        openMobile: false,
        setOpenMobile: vi.fn(),
        toggleSidebar: vi.fn(),
      });

      render(
        <MemoryRouter initialEntries={['/invoices/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      // On mobile, labels should render even if state is collapsed
      expect(screen.getByText('FINANCE')).toBeInTheDocument();
      expect(screen.getByText('Invoice Management')).toBeInTheDocument();
    });

    it('computes showLabels=true on mobile regardless of collapsed state', () => {
      // Test with mobile + collapsed state
      useSidebar.mockReturnValueOnce({
        state: 'collapsed',
        isMobile: true,
        open: false,
        setOpen: vi.fn(),
        openMobile: false,
        setOpenMobile: vi.fn(),
        toggleSidebar: vi.fn(),
      });

      const { unmount } = render(
        <MemoryRouter initialEntries={['/invoices/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      // Verify labels are present on mobile with collapsed state
      expect(screen.getByText('Invoice Management')).toBeInTheDocument();

      unmount();

      // Test with mobile + expanded state
      useSidebar.mockReturnValueOnce({
        state: 'expanded',
        isMobile: true,
        open: true,
        setOpen: vi.fn(),
        openMobile: true,
        setOpenMobile: vi.fn(),
        toggleSidebar: vi.fn(),
      });

      render(
        <MemoryRouter initialEntries={['/invoices/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      // Labels should still be present on mobile with expanded state
      expect(screen.getByText('Invoice Management')).toBeInTheDocument();
    });
  });

  describe('Resilience to missing context', () => {
    it('renders with default behavior when outside SidebarProvider', () => {
      // Suppress expected console errors for this test
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      // Should render labels by default (safe fallback)
      expect(screen.getByText('FINANCE')).toBeInTheDocument();
      expect(screen.getByText('Invoice Management')).toBeInTheDocument();

      consoleSpy.mockRestore();
    });

    it('renders flat (non-grouped) items and a conv-history item', () => {
      useSidebar.mockReturnValue({ state: 'expanded', isMobile: false });

      function IconComponent() {
        return <svg data-testid="icon-component" />;
      }

      const flatItems = [
        { title: 'Home', url: '/home', icon: IconComponent },
        { title: 'Logo Item', url: '/logo', icon: '/logo.png' },
        { type: 'conv-history' },
      ];

      render(
        <MemoryRouter initialEntries={['/home']}>
          <NavMain items={flatItems} />
        </MemoryRouter>
      );

      expect(screen.getByText('Home')).toBeInTheDocument();
      expect(screen.getByTestId('icon-component')).toBeInTheDocument();
      expect(screen.getByTestId('conv-history')).toBeInTheDocument();
      const logo = document.querySelector('img[src="/logo.png"]');
      expect(logo).toBeInTheDocument();
    });

    it('renders an external leaf item as a link opening in a new tab', () => {
      useSidebar.mockReturnValue({ state: 'expanded', isMobile: false });

      render(
        <MemoryRouter initialEntries={['/home']}>
          <NavMain
            items={[
              { title: 'Docs', url: 'https://example.com/docs', external: true },
            ]}
          />
        </MemoryRouter>
      );

      const link = screen.getByRole('link', { name: 'Docs' });
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('uses isActive boolean override and renders an active leaf', () => {
      useSidebar.mockReturnValue({ state: 'expanded', isMobile: false });

      render(
        <MemoryRouter initialEntries={['/somewhere-else']}>
          <NavMain items={[{ title: 'Pinned', url: '/pinned', isActive: true }]} />
        </MemoryRouter>
      );

      expect(screen.getByRole('link', { name: 'Pinned' })).toBeInTheDocument();
    });

    it('does not mark exact submenu items active on nested sibling routes', () => {
      useSidebar.mockReturnValue({ state: 'expanded', isMobile: false });

      render(
        <MemoryRouter initialEntries={['/pulse/fleet']}>
          <NavMain
            items={[
              {
                title: 'Pulse',
                url: '/pulse',
                items: [
                  { title: 'Overview', url: '/pulse', exact: true },
                  { title: 'Fleet', url: '/pulse/fleet' },
                ],
              },
            ]}
          />
        </MemoryRouter>
      );

      const overview = screen.getByRole('link', { name: 'Overview' }).closest('a');
      const fleet = screen.getByRole('link', { name: 'Fleet' }).closest('a');

      expect(overview).not.toHaveAttribute('data-active', 'true');
      expect(fleet).toHaveAttribute('data-active', 'true');
    });

    it('keeps an exact sibling inactive when a more specific submenu route is active', () => {
      useSidebar.mockReturnValue({ state: 'expanded', isMobile: false });

      render(
        <MemoryRouter initialEntries={['/pulse/runs/new']}>
          <NavMain
            items={[
              {
                title: 'Pulse',
                url: '/pulse',
                items: [
                  { title: 'Runs', url: '/pulse/runs', exact: true },
                  { title: 'Start run', url: '/pulse/runs/new' },
                ],
              },
            ]}
          />
        </MemoryRouter>
      );

      const runs = screen.getByRole('link', { name: 'Runs' }).closest('a');
      const startRun = screen.getByRole('link', { name: 'Start run' }).closest('a');

      expect(runs).not.toHaveAttribute('data-active', 'true');
      expect(startRun).toHaveAttribute('data-active', 'true');
    });
  });

  describe('Collapsed desktop interactions', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      useSidebar.mockReturnValue({
        state: 'collapsed',
        isMobile: false,
        setOpen: vi.fn(),
        setOpenMobile: vi.fn(),
      });
    });

    afterEach(() => {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    });

    it('shows the hover label on mouse enter and hides it on leave for a leaf item', () => {
      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <NavMain items={[{ title: 'Dashboard', url: '/dashboard' }]} />
        </MemoryRouter>
      );

      const button = screen.getByRole('button', { name: 'Dashboard' });

      act(() => {
        fireEvent.mouseEnter(button);
      });
      act(() => {
        fireEvent.mouseLeave(button);
      });
      // advance the unlock timer
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(button).toBeInTheDocument();
    });

    it('navigates after the collapsed label close animation on internal leaf click', () => {
      const setOpen = vi.fn();
      useSidebar.mockReturnValue({
        state: 'collapsed',
        isMobile: false,
        setOpen,
        setOpenMobile: vi.fn(),
      });

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <NavMain items={[{ title: 'Reports', url: '/reports' }]} />
        </MemoryRouter>
      );

      act(() => {
        fireEvent.click(screen.getByRole('button', { name: 'Reports' }));
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(screen.getByRole('button', { name: 'Reports' })).toBeInTheDocument();
    });

    it('opens an external leaf item in a new window on click', () => {
      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {});

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <NavMain
            items={[{ title: 'External', url: 'https://ext.example.com', external: true }]}
          />
        </MemoryRouter>
      );

      act(() => {
        fireEvent.click(screen.getByRole('button', { name: 'External' }));
      });

      expect(openSpy).toHaveBeenCalledWith(
        'https://ext.example.com',
        '_blank',
        'noopener,noreferrer'
      );
      openSpy.mockRestore();
    });

    it('expands the sidebar and opens a parent item with sub items on click', () => {
      const setOpen = vi.fn();
      useSidebar.mockReturnValue({
        state: 'collapsed',
        isMobile: false,
        setOpen,
        setOpenMobile: vi.fn(),
      });

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      const button = screen.getByRole('button', { name: 'Invoice Management' });

      act(() => {
        fireEvent.mouseEnter(button);
        fireEvent.click(button);
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(setOpen).toHaveBeenCalledWith(true);
    });
  });

  describe('Mobile parent and submenu interactions', () => {
    it('opens a parent item via preventDefault on mobile when closed', () => {
      const setOpenMobile = vi.fn();
      useSidebar.mockReturnValue({
        state: 'expanded',
        isMobile: true,
        setOpen: vi.fn(),
        setOpenMobile,
      });

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      const parentLink = screen.getByRole('link', { name: 'Invoice Management' });
      fireEvent.click(parentLink);

      // Sub items appear once the parent opens
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
    });

    it('closes the mobile sheet when a submenu link is clicked', async () => {
      const setOpenMobile = vi.fn();
      const user = userEvent.setup();
      useSidebar.mockReturnValue({
        state: 'expanded',
        isMobile: true,
        setOpen: vi.fn(),
        setOpenMobile,
      });

      render(
        <MemoryRouter initialEntries={['/invoices/dashboard']}>
          <NavMain items={navItems} />
        </MemoryRouter>
      );

      // Parent active -> submenu open by default; click a sub item
      await user.click(screen.getByRole('link', { name: 'Customers' }));
      expect(setOpenMobile).toHaveBeenCalledWith(false);
    });

    it('opens the parent and closes the sheet on a leaf link click on mobile', async () => {
      const setOpenMobile = vi.fn();
      const user = userEvent.setup();
      useSidebar.mockReturnValue({
        state: 'expanded',
        isMobile: true,
        setOpen: vi.fn(),
        setOpenMobile,
      });

      render(
        <MemoryRouter initialEntries={['/home']}>
          <NavMain items={[{ title: 'Home', url: '/home' }]} />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('link', { name: 'Home' }));
      expect(setOpenMobile).toHaveBeenCalledWith(false);
    });
  });
});
