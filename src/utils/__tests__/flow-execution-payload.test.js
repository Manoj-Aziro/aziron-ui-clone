import { describe, expect, it } from 'vitest';

import {
  PAYLOAD_STREAMDOWN_CLASS,
  PAYLOAD_STREAMDOWN_CONTROLS,
  extractNodeInputConfigCode,
  formatExecutionPayload,
  redactExecutionPayload,
  resolveExecutionPayloadSections,
  toCodeMarkdown,
  toPayloadMarkdown,
} from '../flow-execution-payload';

describe('flow-execution-payload', () => {
  it('redacts sensitive object fields before formatting execution payloads', () => {
    const formatted = formatExecutionPayload({
      username: 'operator',
      password: 'plain-text-password',
      nested: {
        api_key: 'abc123',
        token: 'token-value',
      },
    });

    expect(formatted).toContain('"username": "operator"');
    expect(formatted).toContain('"password": "[redacted]"');
    expect(formatted).toContain('"api_key": "[redacted]"');
    expect(formatted).toContain('"token": "[redacted]"');
    expect(formatted).not.toContain('plain-text-password');
    expect(formatted).not.toContain('abc123');
    expect(formatted).not.toContain('token-value');
  });

  it('redacts sensitive JSON string fields before rendering markdown', () => {
    const markdown = toPayloadMarkdown(
      '{"node_config":{"credential":"ssh-key","message":"safe to show"}}'
    );

    expect(markdown).toContain('"credential": "[redacted]"');
    expect(markdown).toContain('"message": "safe to show"');
    expect(markdown).not.toContain('ssh-key');
  });

  describe('redactExecutionPayload', () => {
    it('redacts a sensitive top-level key directly', () => {
      expect(redactExecutionPayload('secret-value', 'password')).toBe('[redacted]');
      expect(redactExecutionPayload('secret-value', 'API-KEY')).toBe('[redacted]');
      expect(redactExecutionPayload('secret-value', 'private_key')).toBe('[redacted]');
    });

    it('recurses into arrays without a key', () => {
      const result = redactExecutionPayload([{ token: 'x' }, { name: 'ok' }]);
      expect(result).toEqual([{ token: '[redacted]' }, { name: 'ok' }]);
    });

    it('recurses into nested objects', () => {
      const result = redactExecutionPayload({ outer: { secret: 's', visible: 'v' } });
      expect(result).toEqual({ outer: { secret: '[redacted]', visible: 'v' } });
    });

    it('returns primitives unchanged for non-sensitive keys', () => {
      expect(redactExecutionPayload(42, 'count')).toBe(42);
      expect(redactExecutionPayload(null, 'x')).toBeNull();
      expect(redactExecutionPayload(true, 'flag')).toBe(true);
    });
  });

  describe('formatExecutionPayload edge cases', () => {
    it('returns "Not available" for undefined', () => {
      expect(formatExecutionPayload(undefined)).toBe('Not available');
    });

    it('returns "null" for null', () => {
      expect(formatExecutionPayload(null)).toBe('null');
    });

    it('formats a JSON-like string', () => {
      expect(formatExecutionPayload('{"a":1}')).toContain('"a": 1');
    });

    it('formats a JSON array string', () => {
      expect(formatExecutionPayload('[1,2]')).toContain('1');
    });

    it('returns plain strings untouched', () => {
      expect(formatExecutionPayload('just text')).toBe('just text');
    });

    it('returns whitespace-only strings untouched', () => {
      expect(formatExecutionPayload('   ')).toBe('   ');
    });

    it('returns malformed JSON strings untouched', () => {
      expect(formatExecutionPayload('{not valid json}')).toBe('{not valid json}');
    });

    it('stringifies objects with redaction', () => {
      expect(formatExecutionPayload({ a: 1 })).toContain('"a": 1');
    });

    it('falls back to String() when JSON.stringify throws', () => {
      const circular = {};
      circular.self = circular;
      const result = formatExecutionPayload(circular);
      expect(typeof result).toBe('string');
    });
  });

  describe('toCodeMarkdown', () => {
    it('wraps code with the provided language', () => {
      expect(toCodeMarkdown('const a = 1;', 'js')).toBe('```js\nconst a = 1;\n```');
    });

    it('defaults to javascript when language is empty or non-string', () => {
      expect(toCodeMarkdown('x', '')).toBe('```javascript\nx\n```');
      expect(toCodeMarkdown('x', null)).toBe('```javascript\nx\n```');
      expect(toCodeMarkdown('x')).toBe('```javascript\nx\n```');
    });

    it('trims leading and trailing newlines from code', () => {
      expect(toCodeMarkdown('\n\nhi\n\n', 'py')).toBe('```py\nhi\n```');
    });

    it('passes through non-string source code', () => {
      expect(toCodeMarkdown(123, 'js')).toBe('```js\n123\n```');
    });
  });

  describe('extractNodeInputConfigCode', () => {
    it('returns defaults for non-object input', () => {
      expect(extractNodeInputConfigCode(null)).toEqual({
        code: '',
        language: 'code',
        hasCode: false,
      });
      expect(extractNodeInputConfigCode('str')).toEqual({
        code: '',
        language: 'code',
        hasCode: false,
      });
    });

    it('extracts code and language when present', () => {
      const result = extractNodeInputConfigCode({
        node_config: { code: 'print(1)', language: 'python' },
      });
      expect(result).toEqual({ code: 'print(1)', language: 'python', hasCode: true });
    });

    it('defaults language to "code" and marks empty code as not present', () => {
      const result = extractNodeInputConfigCode({ node_config: { code: '   ' } });
      expect(result).toEqual({ code: '   ', language: 'code', hasCode: false });
    });

    it('handles missing node_config', () => {
      expect(extractNodeInputConfigCode({})).toEqual({
        code: undefined,
        language: 'code',
        hasCode: false,
      });
    });
  });

  describe('resolveExecutionPayloadSections', () => {
    it('returns no payload sections when called with no args', () => {
      const result = resolveExecutionPayloadSections();
      expect(result.hasStreamInput).toBe(false);
      expect(result.hasStreamOutput).toBe(false);
      expect(result.hasExecutionPayload).toBe(false);
      expect(result.resolvedNodeOutput).toBeUndefined();
    });

    it('detects stream input and code from nodeInput', () => {
      const result = resolveExecutionPayloadSections({
        nodeInput: { node_config: { code: 'x()', language: 'js' } },
      });
      expect(result.hasStreamInput).toBe(true);
      expect(result.hasNodeInputCode).toBe(true);
      expect(result.nodeInputConfigCode).toBe('x()');
      expect(result.nodeInputCodeLanguage).toBe('js');
      expect(result.hasExecutionPayload).toBe(true);
    });

    it('uses provided nodeOutput when defined', () => {
      const result = resolveExecutionPayloadSections({
        nodeInput: {},
        nodeOutput: { result: 'ok' },
      });
      expect(result.hasStreamOutput).toBe(true);
      expect(result.resolvedNodeOutput).toEqual({ result: 'ok' });
    });

    it('synthesizes an error output when failed with stream input and no output', () => {
      const result = resolveExecutionPayloadSections({
        nodeInput: {},
        nodeOutput: null,
        isFailed: true,
      });
      expect(result.hasStreamOutput).toBe(true);
      expect(result.resolvedNodeOutput).toEqual({ error: 'Execution failed' });
    });

    it('does not flag stream output when failed but no stream input', () => {
      const result = resolveExecutionPayloadSections({ isFailed: true });
      expect(result.hasStreamOutput).toBe(false);
      // resolvedNodeOutput still synthesized from isFailed flag
      expect(result.resolvedNodeOutput).toEqual({ error: 'Execution failed' });
    });
  });

  describe('exported constants', () => {
    it('exposes streamdown class and controls', () => {
      expect(PAYLOAD_STREAMDOWN_CLASS).toContain('stream-code-container');
      expect(PAYLOAD_STREAMDOWN_CONTROLS).toEqual({ code: true, table: false, mermaid: false });
    });
  });
});
