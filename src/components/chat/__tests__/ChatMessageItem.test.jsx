import { describe, expect, it } from 'vitest';

import { formatJsonMarkdown } from '../formatJsonMarkdown';

describe('formatJsonMarkdown', () => {
  it('pretty prints json code blocks before rendering', () => {
    const input =
      '```json\n{"result":{"command":"kubectl describe pod nginxhttps -n default","execution_time":331950242,"exit_code":1}}\n```';

    const output = formatJsonMarkdown(input);

    expect(output).toContain('```json');
    expect(output).toContain('\n  "result": {\n');
    expect(output).toContain('\n    "command": "kubectl describe pod nginxhttps -n default",\n');
    expect(output).toContain('\n    "execution_time": 331950242,\n');
  });

  it('wraps raw json objects in a formatted json code block', () => {
    const input = '{"status":"ok","count":2}';

    const output = formatJsonMarkdown(input);

    expect(output).toBe('```json\n{\n  "status": "ok",\n  "count": 2\n}\n```');
  });
});
