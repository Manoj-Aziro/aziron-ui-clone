import { describe, expect, it } from 'vitest';

import { EVENT_NARRATIONS, TOOL_NARRATIONS } from '../tool-narrations';

describe('tool narrations', () => {
  it('contains expected aliases for key tool groups', () => {
    expect(TOOL_NARRATIONS.splunk_search).toBe('Querying the Splunk logs...');
    expect(TOOL_NARRATIONS.kubectl_get).toBe('Fetching Kubernetes resources...');
    expect(TOOL_NARRATIONS.jira_create).toBe('Creating a Jira ticket...');
    expect(TOOL_NARRATIONS.write_file).toBe('Writing the file...');
  });

  it('keeps event narration values for special voice flow events', () => {
    expect(EVENT_NARRATIONS.thinking).toBe('Let me think about this...');
    expect(EVENT_NARRATIONS.agent_thinking).toBe('Let me think about this...');
    expect(EVENT_NARRATIONS.tool_execution_start).toBeNull();
    expect(EVENT_NARRATIONS.tool_execution_complete).toBeNull();
  });
});
