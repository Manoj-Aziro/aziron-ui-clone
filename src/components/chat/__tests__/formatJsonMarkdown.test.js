import { describe, expect, it, vi } from 'vitest';
import { formatJsonMarkdown } from '../formatJsonMarkdown';

// Mock the preview-utils module
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  tryParseJson: vi.fn((str) => {
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  }),
}));

describe('formatJsonMarkdown', () => {
  describe('Code block formatting', () => {
    it('should pretty print json code blocks', () => {
      const input =
        '```json\n{"result":{"command":"kubectl describe pod nginxhttps -n default","execution_time":331950242,"exit_code":1}}\n```';

      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('\n  "result": {\n');
      expect(output).toContain('\n    "command": "kubectl describe pod nginxhttps -n default",\n');
      expect(output).toContain('\n    "execution_time": 331950242,\n');
    });

    it('should handle application/json code blocks', () => {
      const input = '```application/json\n{"key":"value"}\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('\n  "key": "value"\n');
    });

    it('should wrap raw json objects in formatted code block', () => {
      const input = '{"status":"ok","count":2}';
      const output = formatJsonMarkdown(input);

      expect(output).toBe('```json\n{\n  "status": "ok",\n  "count": 2\n}\n```');
    });

    it('should handle nested json objects', () => {
      const input = '{"user":{"name":"John","address":{"city":"NYC","zip":"10001"}}}';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('"user": {');
      expect(output).toContain('"name": "John"');
      expect(output).toContain('"city": "NYC"');
    });

    it('should handle json arrays', () => {
      const input = '[1,2,3,4,5]';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('1,');
      expect(output).toContain('5');
    });

    it('should not modify non-json code blocks', () => {
      const input = '```javascript\nconst x = 5;\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toBe(input);
    });

    it('should not modify malformed json code blocks', () => {
      const input = '```json\n{invalid json}\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toBe(input);
    });
  });

  describe('Edge cases', () => {
    it('should return content as-is when it is not a string', () => {
      expect(formatJsonMarkdown(null)).toBeNull();
      expect(formatJsonMarkdown(undefined)).toBeUndefined();
      expect(formatJsonMarkdown(123)).toBe(123);
      expect(formatJsonMarkdown({})).toEqual({});
    });

    it('should return empty string as-is', () => {
      expect(formatJsonMarkdown('')).toBe('');
    });

    it('should return whitespace-only string as-is', () => {
      expect(formatJsonMarkdown('   \n\t  ')).toBe('   \n\t  ');
    });

    it('should return plain text unchanged', () => {
      const plainText = 'This is just plain text with no JSON';
      expect(formatJsonMarkdown(plainText)).toBe(plainText);
    });

    it('should handle multiple json code blocks', () => {
      const input = '```json\n{"first":"block"}\n```\nSome text\n```json\n{"second":"block"}\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('"first": "block"');
      expect(output).toContain('"second": "block"');
    });
  });

  describe('Case insensitivity', () => {
    it('should handle uppercase JSON in code blocks', () => {
      const input = '```JSON\n{"key":"value"}\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('"key": "value"');
    });

    it('should handle mixed case APPLICATION/JSON', () => {
      const input = '```APPLICATION/JSON\n{"key":"value"}\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
    });
  });

  describe('Special characters and escaping', () => {
    it('should handle json with escaped quotes', () => {
      const input = '{"text":"He said \\"Hello\\""}';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('He said');
    });

    it('should handle json with unicode characters', () => {
      const input = '{"emoji":"😀","chinese":"你好"}';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('😀');
      expect(output).toContain('你好');
    });

    it('should handle json with newlines in strings', () => {
      const input = '{"multiline":"line1\\nline2"}';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('line1');
    });
  });

  describe('Whitespace handling', () => {
    it('should trim whitespace around json in code blocks', () => {
      const input = '```json\n   \n{"key":"value"}\n   \n```';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('"key": "value"');
    });

    it('should preserve large raw json as-is and reformat', () => {
      const largeJson = JSON.stringify({
        id: 1,
        name: 'test',
        data: { nested: true, count: 100 },
      });
      const output = formatJsonMarkdown(largeJson);

      expect(output).toContain('```json');
      expect(output).toContain('"id": 1');
      expect(output).toContain('"nested": true');
    });
  });

  describe('Complex real-world scenarios', () => {
    it('should handle kubectl output format', () => {
      const input =
        '```json\n{"status":"Running","pod":"nginx-deployment-66b6c48dd5-abc12","container":{"name":"nginx","image":"nginx:latest"}}\n```';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('"status": "Running"');
      expect(output).toContain('"pod": "nginx-deployment-66b6c48dd5-abc12"');
      expect(output).toContain('"name": "nginx"');
    });

    it('should handle API response format', () => {
      const input = '{"data":{"users":[{"id":1,"email":"test@example.com"}]},"meta":{"total":1}}';
      const output = formatJsonMarkdown(input);

      expect(output).toContain('```json');
      expect(output).toContain('"users": [');
      expect(output).toContain('"email": "test@example.com"');
    });

    it('should not format when content has text before and after json', () => {
      const input = 'Here is some JSON: {"key":"value"} and more text';
      const output = formatJsonMarkdown(input);

      // Should not wrap the whole thing in code blocks since it's not pure JSON
      expect(output).toBe(input);
    });
  });
});
