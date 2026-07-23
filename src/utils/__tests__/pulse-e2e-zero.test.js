import { describe, expect, it } from 'vitest';

import { displayPulseE2eValue, formatPulseE2eLabel, isPulseE2eFixture } from '../pulse-e2e-zero';

describe('pulse e2e zero fixture', () => {
  it('preserves numeric zero instead of replacing it with the fallback edit.......', () => {
    expect(displayPulseE2eValue(0)).toBe(0);
    expect(formatPulseE2eLabel(0)).toBe('value:0');
  });

  it('keeps the sentinel helper narrow', () => {
    expect(isPulseE2eFixture('pulse-e2e')).toBe(true);
  });
});
