import { describe, expect, it } from 'vitest';

import {
  NOTIFICATION_ICONS,
  NOTIFICATION_TYPE_STYLES,
  NOTIFICATION_GROUP_ORDER,
  NOTIFICATION_TABS,
  MOCK_NOTIFICATIONS,
  getNotificationVisualType,
  getNotificationDisplayTag,
  getNotificationInitials,
} from '../constants';

describe('notification constants', () => {
  it('exposes icon, style, order, tab and mock data tables', () => {
    expect(Object.keys(NOTIFICATION_ICONS).length).toBeGreaterThan(0);
    expect(NOTIFICATION_TYPE_STYLES.info.label).toBe('INFO');
    expect(NOTIFICATION_GROUP_ORDER).toContain('critical');
    expect(NOTIFICATION_TABS.map((tab) => tab.id)).toEqual(['all', 'approvals', 'security']);
    expect(MOCK_NOTIFICATIONS.length).toBeGreaterThan(0);
  });
});

describe('getNotificationVisualType', () => {
  it.each([
    [{ type: 'approval' }, 'approval'],
    [{ category: 'approval' }, 'approval'],
    [{ category: 'approvals' }, 'approval'],
    [{ priority: 'critical' }, 'critical'],
    [{ type: 'danger' }, 'critical'],
    [{ type: 'agent_event' }, 'critical'],
    [{ type: 'security' }, 'warning'],
    [{ category: 'security' }, 'warning'],
    [{ type: 'warning' }, 'warning'],
    [{ type: 'success' }, 'success'],
    [{ type: 'something-else' }, 'info'],
    [{}, 'info'],
    [undefined, 'info'],
  ])('maps %o to %s', (notification, expected) => {
    expect(getNotificationVisualType(notification)).toBe(expected);
  });
});

describe('getNotificationDisplayTag', () => {
  it('returns explicit string tags split on separators and uppercased', () => {
    expect(getNotificationDisplayTag({ tags: 'alpha, beta' })).toEqual(['ALPHA', 'BETA']);
  });

  it('deduplicates explicit tags across all sources', () => {
    const result = getNotificationDisplayTag({
      tags: 'alpha',
      tag: 'alpha',
      metadata: { tags: ['beta'] },
    });
    expect(result).toEqual(['ALPHA', 'BETA']);
  });

  it('normalizes object tags via tag/label/name fields', () => {
    expect(getNotificationDisplayTag({ tags: { tag: 'gamma' } })).toEqual(['GAMMA']);
    expect(getNotificationDisplayTag({ tags: { label: 'delta' } })).toEqual(['DELTA']);
    expect(getNotificationDisplayTag({ tags: { name: 'epsilon' } })).toEqual(['EPSILON']);
    expect(getNotificationDisplayTag({ tags: {} })).toEqual([]);
  });

  it('reads tags from nested action_payload and payload sources', () => {
    expect(getNotificationDisplayTag({ action_payload: { tags: 'zeta' } })).toEqual(['ZETA']);
    expect(getNotificationDisplayTag({ payload: { tag: 'eta' } })).toEqual(['ETA']);
  });

  it('falls back to derived tags filtering out the visual label', () => {
    expect(getNotificationDisplayTag({ category: 'security' })).toEqual(['SECURITY']);
    expect(getNotificationDisplayTag({ type: 'agent_event' })).toEqual(['AGENT']);
    expect(getNotificationDisplayTag({ type: 'flow_event' })).toEqual(['WORKFLOW']);
    expect(getNotificationDisplayTag({ type: 'custom' })).toEqual(['CUSTOM']);
  });

  it('drops fallback tags that equal the visual type label', () => {
    // priority critical -> visual label CRITICAL; PRIORITY tag kept, no CRITICAL emitted
    expect(getNotificationDisplayTag({ priority: 'critical' })).toEqual(['PRIORITY']);
  });

  it('returns an empty array when no tags can be derived', () => {
    expect(getNotificationDisplayTag({ type: 'info' })).toEqual([]);
    expect(getNotificationDisplayTag()).toEqual([]);
  });
});

describe('getNotificationInitials', () => {
  it.each([
    [{ source: 'Support Bot' }, 'SB'],
    [{ actor_name: 'Jane Doe' }, 'JD'],
    [{ sender_name: 'alpha_beta' }, 'AB'],
    [{ title: 'single' }, 'S'],
    [{ category: 'one-two-three' }, 'OT'],
    [{}, 'A'],
    [undefined, 'A'],
  ])('derives initials from %o', (notification, expected) => {
    expect(getNotificationInitials(notification)).toBe(expected);
  });

  it('defaults to AZ when source yields no initials', () => {
    expect(getNotificationInitials({ source: '   ' })).toBe('AZ');
  });
});
