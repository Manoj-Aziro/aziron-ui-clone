import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';

import { BaseNode } from '../FlowNodes';
import { convertBackendFlowToReactFlow } from '../utils';

describe('BaseNode if_else handles', () => {
  it('renders a false branch handle that matches backend source_port mapping', () => {
    const backendFlow = {
      id: 'flow-if-else',
      name: 'If Else Flow',
      start_node: 'decision',
      nodes: [
        {
          id: 'decision',
          type: 'if_else',
          name: 'Decision',
          config: { condition: 'variables.should_continue == true' },
          position: { x: 100, y: 100 },
        },
        {
          id: 'notify',
          type: 'notification',
          name: 'Notify',
          position: { x: 340, y: 220 },
        },
      ],
      connections: [
        {
          id: 'conn-false',
          source_node: 'decision',
          source_port: 'false',
          target_node: 'notify',
        },
      ],
    };

    const convertedFlow = convertBackendFlowToReactFlow(backendFlow);
    expect(convertedFlow.edges[0].sourceHandle).toBe('false');

    const decisionNode = convertedFlow.nodes.find((node) => node.id === 'decision');
    const { container } = render(
      <ReactFlowProvider>
        <BaseNode data={decisionNode.data} selected={false} />
      </ReactFlowProvider>
    );

    expect(container.querySelector('[data-handleid="false"]')).not.toBeNull();
  });
});
