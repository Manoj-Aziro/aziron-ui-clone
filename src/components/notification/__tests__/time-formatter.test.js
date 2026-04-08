import { describe, expect, it } from 'vitest';

import { formatNotificationTime } from '../time-formatter';

describe('formatNotificationTime', () => {
  it('normalizes minute and month shorthand variants explicitly', () => {
    expect(formatNotificationTime('5 min ago')).toBe('5m ago');
    expect(formatNotificationTime('2 mo ago')).toBe('2mo ago');
  });
});
