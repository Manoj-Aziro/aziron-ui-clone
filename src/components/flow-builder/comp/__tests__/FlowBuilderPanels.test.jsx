import { describe, it, expect, vi } from 'vitest';

vi.mock('../FlowExecutionSidebar', () => ({ FlowExecutionSidebar: () => null }));
vi.mock('../FlowNodeDetailsSidebar', () => ({ FlowNodeDetailsSidebar: () => null }));

describe('FlowBuilderPanels barrel', () => {
  it('re-exports the panel components', async () => {
    const barrel = await import('../FlowBuilderPanels');
    expect(typeof barrel.FlowExecutionSidebar).toBe('function');
    expect(typeof barrel.FlowNodeDetailsSidebar).toBe('function');
  });
});
