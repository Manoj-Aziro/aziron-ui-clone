import { describe, expect, it } from 'vitest';

import { formatLabel } from '../tools-config-step-utils';

describe('tools-config-step-utils', () => {
  it('formats snake/kebab labels into title case', () => {
    expect(formatLabel('tool_config-step')).toBe('Tool Config Step');
    expect(formatLabel('  many   words_here ')).toBe('Many Words Here');
    expect(formatLabel('')).toBe('');
  });
});
