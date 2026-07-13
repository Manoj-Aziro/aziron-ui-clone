import { describe, expect, it, vi } from 'vitest';

import { ansiToHtml, stripAnsi } from '../ansi';

describe('ansi utils', () => {
  describe('ansiToHtml', () => {
    it('returns empty string for falsy input', () => {
      expect(ansiToHtml('')).toBe('');
      expect(ansiToHtml(null)).toBe('');
      expect(ansiToHtml(undefined)).toBe('');
      expect(ansiToHtml(0)).toBe('');
    });

    it('converts plain text without ansi codes', () => {
      expect(ansiToHtml('hello world')).toBe('hello world');
    });

    it('escapes XML special characters in plain text', () => {
      const result = ansiToHtml('<b>&</b>');
      expect(result).toContain('&lt;');
      expect(result).toContain('&amp;');
      expect(result).toContain('&gt;');
    });

    it('converts ansi color codes into html spans', () => {
      // \x1b[31m = red foreground
      const result = ansiToHtml('\x1b[31mRED\x1b[0m');
      expect(result).toContain('span');
      expect(result).toContain('RED');
    });

    it('coerces non-string values to string before conversion', () => {
      expect(ansiToHtml(12345)).toBe('12345');
    });

    it('falls back to manual escaping when the converter throws', async () => {
      // Re-import with a mocked converter that throws to hit the catch branch.
      vi.resetModules();
      vi.doMock('ansi-to-html', () => ({
        default: class {
          toHtml() {
            throw new Error('boom');
          }
        },
      }));
      const { ansiToHtml: ansiToHtmlMocked } = await import('../ansi');
      const result = ansiToHtmlMocked('<a>&</a>');
      expect(result).toBe('&lt;a&gt;&amp;&lt;/a&gt;');
      vi.doUnmock('ansi-to-html');
      vi.resetModules();
    });
  });

  describe('stripAnsi', () => {
    it('returns empty string for falsy input', () => {
      expect(stripAnsi('')).toBe('');
      expect(stripAnsi(null)).toBe('');
      expect(stripAnsi(undefined)).toBe('');
    });

    it('removes ansi escape sequences', () => {
      expect(stripAnsi('\x1b[31mRED\x1b[0m')).toBe('RED');
    });

    it('leaves plain text unchanged', () => {
      expect(stripAnsi('plain text')).toBe('plain text');
    });

    it('coerces non-string input to string', () => {
      expect(stripAnsi(999)).toBe('999');
    });
  });
});
