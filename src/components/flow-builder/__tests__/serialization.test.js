import { describe, expect, it, vi } from 'vitest';

import { buildSerializableFlowOverviewSteps, sanitizeFlowNodeForRedux } from '../serialization';

describe('flow-builder serialization', () => {
  it('removes view-only component and callback fields from Redux node snapshots', () => {
    const Icon = vi.fn();
    const node = {
      id: 'node-1',
      type: 'base-node',
      selected: true,
      position: { x: 10, y: 20 },
      data: {
        label: 'Fetch customer',
        nodeType: 'api_call',
        status: 'Idle',
        icon: Icon,
        onDelete: vi.fn(),
        onCopy: vi.fn(),
        onPlay: vi.fn(),
        onAddBranchLeft: vi.fn(),
        onAddBranchRight: vi.fn(),
        config: { url: '/customers' },
      },
    };

    const sanitized = sanitizeFlowNodeForRedux(node);

    expect(sanitized).toMatchObject({
      id: 'node-1',
      type: 'base-node',
      selected: true,
      position: { x: 10, y: 20 },
      data: {
        label: 'Fetch customer',
        nodeType: 'api_call',
        status: 'Idle',
        config: { url: '/customers' },
      },
    });
    expect(sanitized.data).not.toHaveProperty('icon');
    expect(sanitized.data).not.toHaveProperty('onDelete');
    expect(sanitized.data).not.toHaveProperty('onCopy');
    expect(sanitized.data).not.toHaveProperty('onPlay');
    expect(sanitized.data).not.toHaveProperty('onAddBranchLeft');
    expect(sanitized.data).not.toHaveProperty('onAddBranchRight');
  });

  it('builds compact serializable steps for the flow overview', () => {
    const Icon = vi.fn();
    const steps = buildSerializableFlowOverviewSteps([
      {
        id: 'node-1',
        type: 'base-node',
        position: { x: 0, y: 0 },
        data: {
          label: 'Start',
          nodeType: 'chat_trigger',
          status: 'Completed',
          description: 'Receives prompt',
          icon: Icon,
          onDelete: vi.fn(),
          config: { ignoredInOverview: true },
        },
      },
    ]);

    expect(steps).toEqual([
      {
        id: 'node-1',
        type: 'base-node',
        position: { x: 0, y: 0 },
        data: {
          label: 'Start',
          nodeType: 'chat_trigger',
          status: 'Completed',
          description: 'Receives prompt',
        },
      },
    ]);
  });
});
