import { describe, it, expect, vi } from 'vitest';

// Mock every re-exported module to keep the barrel import cheap and side-effect free.
vi.mock('../useFlowVersions', () => ({ useFlowVersions: () => {} }));
vi.mock('../useFlowExecutionHistory', () => ({ useFlowExecutionHistory: () => {} }));
vi.mock('../useFlowNodeSync', () => ({ useFlowNodeSync: () => {} }));
vi.mock('../useFlowHydration', () => ({ useFlowHydration: () => {} }));
vi.mock('../useExecutionAutoCenter', () => ({ useExecutionAutoCenter: () => {} }));
vi.mock('../useFlowExecutionController', () => ({ useFlowExecutionController: () => {} }));
vi.mock('../useDecoratedGraph', () => ({ useDecoratedGraph: () => {} }));
vi.mock('../useFlowNodeInsertion', () => ({ useFlowNodeInsertion: () => {} }));
vi.mock('../useFlowHeaderConfig', () => ({ useFlowHeaderConfig: () => {} }));
vi.mock('../useFlowViewportLayout', () => ({ useFlowViewportLayout: () => {} }));
vi.mock('../useFlowListFilters', () => ({ useFlowListFilters: () => {} }));
vi.mock('../useFlowBuilderHeaderActions', () => ({ useFlowBuilderHeaderActions: () => {} }));
vi.mock('../useFlowGraphState', () => ({ useFlowGraphState: () => {} }));
vi.mock('../useFlowCanvasHandlers', () => ({ useFlowCanvasHandlers: () => {} }));
vi.mock('../useFlowExecutionStrip', () => ({ useFlowExecutionStrip: () => {} }));
vi.mock('../useFlowReduxSync', () => ({ useFlowReduxSync: () => {} }));
vi.mock('../useFlowSubmit', () => ({ useFlowSubmit: () => {} }));
vi.mock('../useFlowsPage', () => ({ useFlowsPage: () => {} }));

describe('hooks/index barrel', () => {
  it('re-exports the flow-builder hooks', async () => {
    const barrel = await import('../index');
    expect(typeof barrel.useFlowVersions).toBe('function');
    expect(typeof barrel.useFlowSubmit).toBe('function');
    expect(typeof barrel.useFlowsPage).toBe('function');
    expect(typeof barrel.useFlowGraphState).toBe('function');
  });
});
