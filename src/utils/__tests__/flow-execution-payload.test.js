import { describe, expect, it } from 'vitest';

import { formatExecutionPayload, toPayloadMarkdown } from '../flow-execution-payload';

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
});
