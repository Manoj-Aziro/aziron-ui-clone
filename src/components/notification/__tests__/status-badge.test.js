import { afterEach, describe, expect, it, vi } from 'vitest';

import { getNotificationStatusBadge } from '../status-badge';

describe('getNotificationStatusBadge', () => {
  it.each([
    [{ type: 'approval' }, 'approval', 'APPROVAL'],
    [{ priority: 'critical' }, 'critical', 'CRITICAL'],
    [{ type: 'warning' }, 'warning', 'WARNING'],
    [{ type: 'success' }, 'success', 'SUCCESS'],
    [{ type: 'info' }, 'info', 'INFO'],
    [{}, 'info', 'INFO'],
  ])('returns badge for %o', (notification, type, label) => {
    const badge = getNotificationStatusBadge(notification);
    expect(badge.show).toBe(true);
    expect(badge.type).toBe(type);
    expect(badge.label).toBe(label);
  });
});

describe('getNotificationStatusBadge fallback', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('@/components/notification/constants');
  });

  it('falls back to the info style when the visual type has no style entry', async () => {
    vi.resetModules();
    vi.doMock('@/components/notification/constants', () => ({
      getNotificationVisualType: () => 'unknown-type',
      NOTIFICATION_TYPE_STYLES: {
        info: { label: 'INFO' },
      },
    }));

    const { getNotificationStatusBadge: fallbackBadge } = await import('../status-badge');
    const badge = fallbackBadge({ type: 'whatever' });

    expect(badge.show).toBe(true);
    expect(badge.type).toBe('unknown-type');
    expect(badge.label).toBe('INFO');
  });
});
