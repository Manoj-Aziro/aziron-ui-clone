import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { SidebarCollapseToggle } from '../SidebarCollapseToggle';

vi.mock('@/components/ui/sidebar', () => ({
  useSidebar: vi.fn(),
}));

import { useSidebar } from '@/components/ui/sidebar';

describe('SidebarCollapseToggle', () => {
  let mockToggleSidebar;

  beforeEach(() => {
    vi.clearAllMocks();
    mockToggleSidebar = vi.fn();
    vi.mocked(useSidebar).mockReturnValue({
      state: 'expanded',
      toggleSidebar: mockToggleSidebar,
    });
  });

  describe('sidebar context (no custom props)', () => {
    it('renders a button with accessible label', () => {
      render(<SidebarCollapseToggle />);
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    it('shows "Collapse sidebar" aria-label when sidebar is expanded', () => {
      render(<SidebarCollapseToggle />);
      expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    });

    it('shows "Expand sidebar" aria-label when sidebar is collapsed', () => {
      vi.mocked(useSidebar).mockReturnValue({
        state: 'collapsed',
        toggleSidebar: mockToggleSidebar,
      });
      render(<SidebarCollapseToggle />);
      expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    });

    it('calls context toggleSidebar when clicked', async () => {
      const user = userEvent.setup();
      render(<SidebarCollapseToggle />);
      await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
      expect(mockToggleSidebar).toHaveBeenCalledTimes(1);
    });

    it('calls context toggleSidebar on click from collapsed state', async () => {
      const user = userEvent.setup();
      vi.mocked(useSidebar).mockReturnValue({
        state: 'collapsed',
        toggleSidebar: mockToggleSidebar,
      });
      render(<SidebarCollapseToggle />);
      await user.click(screen.getByRole('button', { name: 'Expand sidebar' }));
      expect(mockToggleSidebar).toHaveBeenCalledTimes(1);
    });
  });

  describe('custom props override', () => {
    it('uses customState over context state — shows expand label when customState is collapsed', () => {
      // Context says expanded, but customState says collapsed
      render(<SidebarCollapseToggle customState="collapsed" onCustomToggle={vi.fn()} />);
      expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    });

    it('uses customState over context state — shows collapse label when customState is expanded', () => {
      vi.mocked(useSidebar).mockReturnValue({
        state: 'collapsed',
        toggleSidebar: mockToggleSidebar,
      });
      render(<SidebarCollapseToggle customState="expanded" onCustomToggle={vi.fn()} />);
      expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    });

    it('calls onCustomToggle (not context toggleSidebar) when clicked with custom props', async () => {
      const user = userEvent.setup();
      const onCustomToggle = vi.fn();
      render(<SidebarCollapseToggle customState="collapsed" onCustomToggle={onCustomToggle} />);
      await user.click(screen.getByRole('button', { name: 'Expand sidebar' }));
      expect(onCustomToggle).toHaveBeenCalledTimes(1);
      expect(mockToggleSidebar).not.toHaveBeenCalled();
    });
  });

  describe('null context fallback', () => {
    it('defaults to "expanded" when useSidebar returns null', () => {
      vi.mocked(useSidebar).mockReturnValue(null);
      render(<SidebarCollapseToggle />);
      expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
    });

    it('renders without crashing when useSidebar returns null and no custom props', () => {
      vi.mocked(useSidebar).mockReturnValue(null);
      expect(() => render(<SidebarCollapseToggle />)).not.toThrow();
    });
  });
});
