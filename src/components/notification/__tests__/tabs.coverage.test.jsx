import { render, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationTabs } from '../tabs';

const { dispatch, setActiveTab, selectActiveTab, selectNotifications, state } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  setActiveTab: vi.fn((id) => ({ type: 'notifications/setActiveTab', payload: id })),
  selectActiveTab: vi.fn((s) => s.activeTab),
  selectNotifications: vi.fn((s) => s.notifications),
  state: {
    activeTab: 'all',
    notifications: [],
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, opts) => opts?.defaultValue || key }),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (selector) => selector(state),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  setActiveTab,
  selectActiveTab,
  selectNotifications,
}));

const setState = (next) => {
  Object.assign(state, next);
};

beforeEach(() => {
  setState({ activeTab: 'all', notifications: [] });
});

afterEach(() => {
  dispatch.mockClear();
  setActiveTab.mockClear();
});

describe('NotificationTabs', () => {
  it('renders one tab per NOTIFICATION_TABS entry inside a tablist', () => {
    render(<NotificationTabs />);

    const tablist = screen.getByRole('tablist');
    expect(tablist).toBeInTheDocument();

    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs.map((t) => t.textContent)).toEqual(
      expect.arrayContaining(['All', 'Approvals', 'Security'])
    );
  });

  it('marks the active tab with aria-selected and renders the active underline indicator', () => {
    setState({ activeTab: 'approvals' });
    render(<NotificationTabs />);

    const approvals = screen.getByRole('tab', { name: /approvals/i });
    const all = screen.getByRole('tab', { name: /all/i });

    expect(approvals).toHaveAttribute('aria-selected', 'true');
    expect(all).toHaveAttribute('aria-selected', 'false');

    // active tab gets the blue active text class
    expect(approvals.className).toContain('text-[#2563eb]');
    // inactive tab gets the muted text class
    expect(all.className).toContain('text-[#64748b]');
  });

  it('dispatches setActiveTab with the tab id when a tab is clicked', () => {
    render(<NotificationTabs />);

    fireEvent.click(screen.getByRole('tab', { name: /security/i }));

    expect(setActiveTab).toHaveBeenCalledWith('security');
    expect(dispatch).toHaveBeenCalledWith({
      type: 'notifications/setActiveTab',
      payload: 'security',
    });
  });

  it('shows no badge when there are no notifications', () => {
    render(<NotificationTabs />);

    // text content should be exactly the labels with no numeric badge
    const all = screen.getByRole('tab', { name: /all/i });
    expect(all.textContent).toBe('All');
  });

  it('counts every unread notification under the "all" tab (is_read boolean branch)', () => {
    setState({
      activeTab: 'all',
      notifications: [
        { id: 1, is_read: false, category: 'approvals' },
        { id: 2, is_read: false, category: 'security' },
        { id: 3, is_read: true, category: 'all' }, // read -> not counted
      ],
    });
    render(<NotificationTabs />);

    const all = screen.getByRole('tab', { name: /all/i });
    expect(within(all).getByText('2')).toBeInTheDocument();
  });

  it('counts approvals via category "approvals", category "approval", and type "approval"', () => {
    setState({
      activeTab: 'all',
      notifications: [
        { id: 1, is_read: false, category: 'approvals' },
        { id: 2, is_read: false, category: 'approval' },
        { id: 3, is_read: false, type: 'approval' },
        { id: 4, is_read: false, category: 'security' }, // not an approval
      ],
    });
    render(<NotificationTabs />);

    const approvals = screen.getByRole('tab', { name: /approvals/i });
    expect(within(approvals).getByText('3')).toBeInTheDocument();
  });

  it('counts security via category "security" and type "security"', () => {
    setState({
      activeTab: 'all',
      notifications: [
        { id: 1, is_read: false, category: 'security' },
        { id: 2, is_read: false, type: 'security' },
        { id: 3, is_read: false, category: 'approvals' }, // not security
      ],
    });
    render(<NotificationTabs />);

    const security = screen.getByRole('tab', { name: /security/i });
    expect(within(security).getByText('2')).toBeInTheDocument();
  });

  it('treats notifications without is_read as unread unless read_at/readAt is set (fallback branch)', () => {
    setState({
      activeTab: 'all',
      notifications: [
        { id: 1, category: 'all' }, // no flags -> unread
        { id: 2, category: 'all', read_at: '2024-01-01T00:00:00Z' }, // read
        { id: 3, category: 'all', readAt: '2024-01-01T00:00:00Z' }, // read (camelCase)
      ],
    });
    render(<NotificationTabs />);

    const all = screen.getByRole('tab', { name: /all/i });
    expect(within(all).getByText('1')).toBeInTheDocument();
  });

  it('applies the active badge style on the active tab and muted style on inactive tabs', () => {
    setState({
      activeTab: 'approvals',
      notifications: [
        { id: 1, is_read: false, category: 'approvals' },
        { id: 2, is_read: false, category: 'security' },
      ],
    });
    render(<NotificationTabs />);

    const approvals = screen.getByRole('tab', { name: /approvals/i });
    const security = screen.getByRole('tab', { name: /security/i });

    const activeBadge = within(approvals).getByText('1');
    const inactiveBadge = within(security).getByText('1');

    expect(activeBadge.className).toContain('bg-[#2563eb]');
    expect(inactiveBadge.className).toContain('bg-[#f1f5f9]');
  });

  it('does not count read notifications even when they match a tab', () => {
    setState({
      activeTab: 'all',
      notifications: [
        { id: 1, is_read: true, category: 'approvals' },
        { id: 2, read_at: 'x', category: 'security' },
      ],
    });
    render(<NotificationTabs />);

    expect(screen.getByRole('tab', { name: /approvals/i }).textContent).toBe('Approvals');
    expect(screen.getByRole('tab', { name: /security/i }).textContent).toBe('Security');
  });
});
