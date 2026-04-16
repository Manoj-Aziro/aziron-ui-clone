import { describe, expect, it } from 'vitest';

import { buildFlowExecuteStreamUrl } from '@/utils/flow-util';

describe('buildFlowExecuteStreamUrl', () => {
  it('includes selected version as query parameter', () => {
    const url = buildFlowExecuteStreamUrl('flow-123', 7);
    expect(url).toContain('/api/v1/flows/flow-123/execute/stream?version=7');
  });

  it('uses latest endpoint when no version is selected', () => {
    const url = buildFlowExecuteStreamUrl('flow-123', null);
    expect(url).toContain('/api/v1/flows/flow-123/execute/stream');
    expect(url).not.toContain('?version=');
  });
});
