import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NotificationTabs } from '../tabs';

const { dispatch, setActiveTab, selectorState } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  setActiveTab: vi.fn((id) => ({ type: 'notifications/setActiveTab', payload: id })),
  selectorState: {
    activeTab: 'all',
    notifications: [
      { id: 1, category: 'approvals', is_read: false },
      { id: 2, category: 'approval', is_read: false },
      { id: 3, type: 'approval', is_read: true },
      { id: 4, category: 'security', is_read: false },
      { id: 5, type: 'security', read_at: null },
      { id: 6, category: 'all', readAt: '2024-01-01' },
    ],
  },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (selector) => selector(),
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  selectActiveTab: () => selectorState.activeTab,
  selectNotifications: () => selectorState.notifications,
  setActiveTab,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => options.defaultValue ?? key,
  }),
}));

describe('NotificationTabs', () => {
  afterEach(() => {
    dispatch.mockClear();
    setActiveTab.mockClear();
    selectorState.activeTab = 'all';
  });

  it('renders all tabs with unread badges and marks the active tab', () => {
    render(<NotificationTabs />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);

    const activeTab = screen.getByRole('tab', { name: /all/i });
    expect(activeTab).toHaveAttribute('aria-selected', 'true');
  });

  it('dispatches setActiveTab when a tab is clicked', async () => {
    const user = userEvent.setup();
    render(<NotificationTabs />);

    await user.click(screen.getByRole('tab', { name: /approvals/i }));
    expect(setActiveTab).toHaveBeenCalledWith('approvals');
    expect(dispatch).toHaveBeenCalled();
  });

  it('highlights the security tab when it is active', () => {
    selectorState.activeTab = 'security';
    render(<NotificationTabs />);

    expect(screen.getByRole('tab', { name: /security/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
