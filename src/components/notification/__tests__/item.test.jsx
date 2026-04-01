import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationItem } from '../item';

const { dispatch, markNotificationRead, measurementState } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  markNotificationRead: vi.fn((id) => ({
    type: 'notifications/markNotificationRead',
    payload: id,
  })),
  measurementState: {
    scrollHeight: 80,
  },
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock('@/redux/slices/notificationSlice', () => ({
  markNotificationRead,
}));

vi.mock('@/components/notification/actions', () => ({
  NotificationActions: () => <div>Actions</div>,
}));

vi.mock('@/components/notification/constants', () => ({
  NOTIFICATION_ICONS: {
    info: (props) => <svg {...props} data-testid="notification-icon" />,
  },
  NOTIFICATION_TYPE_STYLES: {
    info: {
      iconWrap: '',
      icon: '',
      badge: '',
    },
  },
}));

vi.mock('@/components/notification/time-formatter', () => ({
  formatNotificationTime: () => 'now',
}));

vi.mock('@/components/notification/status-badge', () => ({
  getNotificationStatusBadge: () => ({ show: false, label: '' }),
}));

describe('NotificationItem', () => {
  beforeEach(() => {
    dispatch.mockClear();
    markNotificationRead.mockClear();
    measurementState.scrollHeight = 80;

    const originalGetComputedStyle = window.getComputedStyle.bind(window);

    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const styles = originalGetComputedStyle(element);

      return {
        ...styles,
        lineHeight: '20px',
        getPropertyValue: (property) => {
          if (property === 'line-height') {
            return '20px';
          }

          return styles.getPropertyValue(property);
        },
      };
    });

    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return measurementState.scrollHeight;
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('toggles the message when clicking an item with more than three lines', async () => {
    const user = userEvent.setup();
    const notification = {
      id: 'notification-1',
      title: 'Build finished',
      message: 'This is a long notification message that should expand and collapse.',
      type: 'info',
      category: 'all',
      status: 'unread',
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    render(<NotificationItem notification={notification} />);

    const item = screen.getByRole('button', { name: /build finished\. unread/i });
    const message = screen.getByText(notification.message);

    await waitFor(() => {
      expect(message).toHaveClass('line-clamp-3');
    });

    await user.click(item);

    expect(markNotificationRead).toHaveBeenCalledWith(notification.id);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'notifications/markNotificationRead',
      payload: notification.id,
    });
    expect(message).not.toHaveClass('line-clamp-3');
    expect(item).toHaveAttribute('aria-expanded', 'true');

    await user.click(item);

    expect(message).toHaveClass('line-clamp-3');
    expect(item).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not toggle when the message fits within three lines', async () => {
    const user = userEvent.setup();
    measurementState.scrollHeight = 60;

    const notification = {
      id: 'notification-2',
      title: 'Short update',
      message: 'Short message.',
      type: 'info',
      category: 'all',
      status: 'unread',
      created_at: '2026-04-01T12:00:00Z',
      actions: [],
    };

    render(<NotificationItem notification={notification} />);

    const item = screen.getByRole('button', { name: /short update\. unread/i });
    const message = screen.getByText(notification.message);

    await user.click(item);

    expect(markNotificationRead).toHaveBeenCalledWith(notification.id);
    expect(message).not.toHaveClass('line-clamp-3');
    expect(item).not.toHaveAttribute('aria-expanded');
  });
});
