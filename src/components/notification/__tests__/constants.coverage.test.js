import { describe, it, expect } from 'vitest';
import {
  NOTIFICATION_ICONS,
  NOTIFICATION_TYPE_STYLES,
  NOTIFICATION_GROUP_ORDER,
  getNotificationVisualType,
  getNotificationDisplayTag,
  getNotificationInitials,
  MOCK_NOTIFICATIONS,
  NOTIFICATION_TABS,
} from '../constants';

describe('notification constants exports', () => {
  it('NOTIFICATION_ICONS maps every known key to a component', () => {
    const keys = [
      'approval',
      'security',
      'agent_event',
      'flow_event',
      'custom',
      'success',
      'warning',
      'danger',
      'critical',
      'info',
    ];
    keys.forEach((key) => {
      expect(NOTIFICATION_ICONS[key]).toBeTruthy();
    });
  });

  it('NOTIFICATION_TYPE_STYLES has a label matching its key (uppercased)', () => {
    Object.entries(NOTIFICATION_TYPE_STYLES).forEach(([key, style]) => {
      expect(style.label).toBe(key.toUpperCase());
      expect(style.accent).toMatch(/^#/);
      expect(typeof style.badge).toBe('string');
      expect(typeof style.iconWrap).toBe('string');
      expect(typeof style.icon).toBe('string');
    });
  });

  it('NOTIFICATION_GROUP_ORDER lists the visual groups in priority order', () => {
    expect(NOTIFICATION_GROUP_ORDER).toEqual([
      'critical',
      'warning',
      'approval',
      'success',
      'info',
    ]);
  });

  it('MOCK_NOTIFICATIONS contains expected shape', () => {
    expect(Array.isArray(MOCK_NOTIFICATIONS)).toBe(true);
    expect(MOCK_NOTIFICATIONS).toHaveLength(5);
    MOCK_NOTIFICATIONS.forEach((n) => {
      expect(n).toHaveProperty('id');
      expect(n).toHaveProperty('title');
      expect(n).toHaveProperty('type');
    });
    // approval entry carries actions
    const approval = MOCK_NOTIFICATIONS.find((n) => n.type === 'approval');
    expect(approval.actions).toHaveLength(2);
  });

  it('NOTIFICATION_TABS define all/approvals/security tabs', () => {
    expect(NOTIFICATION_TABS.map((t) => t.id)).toEqual(['all', 'approvals', 'security']);
    NOTIFICATION_TABS.forEach((t) => expect(t.label).toBeTruthy());
  });
});

describe('getNotificationVisualType', () => {
  it('returns info for empty/undefined input', () => {
    expect(getNotificationVisualType()).toBe('info');
    expect(getNotificationVisualType({})).toBe('info');
    expect(getNotificationVisualType({ type: 'unknown' })).toBe('info');
  });

  it('returns approval for type approval', () => {
    expect(getNotificationVisualType({ type: 'approval' })).toBe('approval');
  });

  it('returns approval for category approval', () => {
    expect(getNotificationVisualType({ category: 'approval' })).toBe('approval');
  });

  it('returns approval for category approvals (plural)', () => {
    expect(getNotificationVisualType({ category: 'Approvals' })).toBe('approval');
  });

  it('returns critical for priority critical', () => {
    expect(getNotificationVisualType({ priority: 'CRITICAL' })).toBe('critical');
  });

  it('returns critical for type danger', () => {
    expect(getNotificationVisualType({ type: 'danger' })).toBe('critical');
  });

  it('returns critical for type agent_event', () => {
    expect(getNotificationVisualType({ type: 'agent_event' })).toBe('critical');
  });

  it('returns warning for type security', () => {
    expect(getNotificationVisualType({ type: 'security' })).toBe('warning');
  });

  it('returns warning for category security', () => {
    expect(getNotificationVisualType({ category: 'security' })).toBe('warning');
  });

  it('returns warning for type warning', () => {
    expect(getNotificationVisualType({ type: 'warning' })).toBe('warning');
  });

  it('returns success for type success', () => {
    expect(getNotificationVisualType({ type: 'success' })).toBe('success');
  });

  it('prioritizes approval over critical', () => {
    expect(
      getNotificationVisualType({ type: 'approval', priority: 'critical' })
    ).toBe('approval');
  });
});

describe('getNotificationDisplayTag', () => {
  it('returns empty array for empty/undefined notification', () => {
    expect(getNotificationDisplayTag()).toEqual([]);
    expect(getNotificationDisplayTag({})).toEqual([]);
  });

  it('normalizes a string tag (uppercased, trimmed)', () => {
    expect(getNotificationDisplayTag({ tag: ' urgent ' })).toEqual(['URGENT']);
  });

  it('splits string tags on pipe and comma', () => {
    expect(getNotificationDisplayTag({ tags: 'one|two, three' })).toEqual([
      'ONE',
      'TWO',
      'THREE',
    ]);
  });

  it('dedupes explicit tags from multiple sources', () => {
    const result = getNotificationDisplayTag({
      tags: 'alpha',
      tag: 'alpha',
      metadata: { tag: 'beta' },
    });
    expect(result).toEqual(['ALPHA', 'BETA']);
  });

  it('reads tags from array of strings', () => {
    expect(getNotificationDisplayTag({ tags: ['x', 'y'] })).toEqual(['X', 'Y']);
  });

  it('reads tags from array of objects with tag/label/name', () => {
    const result = getNotificationDisplayTag({
      tags: [{ tag: 'aa' }, { label: 'bb' }, { name: 'cc' }],
    });
    expect(result).toEqual(['AA', 'BB', 'CC']);
  });

  it('reads tags from object with empty fields gives nothing', () => {
    expect(getNotificationDisplayTag({ tags: {} })).toEqual([]);
  });

  it('reads tags from action_payload and payload', () => {
    expect(getNotificationDisplayTag({ action_payload: { tags: 'ap' } })).toEqual([
      'AP',
    ]);
    expect(getNotificationDisplayTag({ payload: { tag: 'pl' } })).toEqual(['PL']);
  });

  it('falls back to SECURITY tag for security category', () => {
    expect(getNotificationDisplayTag({ category: 'security' })).toEqual([
      'SECURITY',
    ]);
  });

  it('falls back to AGENT tag for agent_event type', () => {
    // agent_event -> visual critical (label CRITICAL), AGENT not filtered out
    expect(getNotificationDisplayTag({ type: 'agent_event' })).toEqual(['AGENT']);
  });

  it('falls back to WORKFLOW tag for flow_event type', () => {
    expect(getNotificationDisplayTag({ type: 'flow_event' })).toEqual([
      'WORKFLOW',
    ]);
  });

  it('falls back to CUSTOM tag for custom type', () => {
    expect(getNotificationDisplayTag({ type: 'custom' })).toEqual(['CUSTOM']);
  });

  it('falls back to PRIORITY tag for critical priority', () => {
    expect(getNotificationDisplayTag({ priority: 'critical' })).toEqual([
      'PRIORITY',
    ]);
  });

  it('combines multiple fallback tags and dedupes', () => {
    const result = getNotificationDisplayTag({
      category: 'security',
      type: 'flow_event',
      priority: 'critical',
    });
    expect(result).toEqual(expect.arrayContaining(['SECURITY', 'WORKFLOW', 'PRIORITY']));
    expect(result).toHaveLength(3);
  });

  it('explicit tags take precedence over fallback tags', () => {
    const result = getNotificationDisplayTag({
      tag: 'explicit',
      category: 'security',
    });
    expect(result).toEqual(['EXPLICIT']);
  });
});

describe('getNotificationInitials', () => {
  it('falls back to Aziron source -> A initial for empty notification', () => {
    // default sourceText is 'Aziron' (single word) -> initial 'A'
    expect(getNotificationInitials()).toBe('A');
    expect(getNotificationInitials({})).toBe('A');
  });

  it('uses source first', () => {
    expect(getNotificationInitials({ source: 'John Doe' })).toBe('JD');
  });

  it('falls back to actor_name', () => {
    expect(getNotificationInitials({ actor_name: 'Jane Roe' })).toBe('JR');
  });

  it('falls back to sender_name', () => {
    expect(getNotificationInitials({ sender_name: 'Sam Lee' })).toBe('SL');
  });

  it('falls back to title', () => {
    expect(getNotificationInitials({ title: 'Security Alert' })).toBe('SA');
  });

  it('falls back to category', () => {
    expect(getNotificationInitials({ category: 'approvals' })).toBe('A');
  });

  it('splits on underscores and dashes', () => {
    expect(getNotificationInitials({ source: 'agent_event' })).toBe('AE');
    expect(getNotificationInitials({ source: 'foo-bar' })).toBe('FB');
  });

  it('takes only first two words', () => {
    expect(getNotificationInitials({ source: 'One Two Three' })).toBe('OT');
  });

  it('returns AZ when source resolves to empty initials', () => {
    expect(getNotificationInitials({ source: '   ' })).toBe('AZ');
  });

  it('uppercases single letter from single word source', () => {
    expect(getNotificationInitials({ source: 'bot' })).toBe('B');
  });
});
