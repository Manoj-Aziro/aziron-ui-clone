import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    it('expands the sidebar when clicking a collapsed parent item with subitems', async () => {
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

      expect(screen.getByTestId('location-path')).toHaveTextContent('/dashboard');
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
  });
});
