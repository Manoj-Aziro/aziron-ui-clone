import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';

import { convertBackendFlowToReactFlow } from '../utils';
import { BaseNode } from '../comp/FlowNodes';

describe('BaseNode if_else handles', () => {
  it('keeps side handles mounted in CSS so drag math can still resolve edge anchors', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/components/flow-builder/flow-builder.css'),
      'utf8'
    );
    const sideHandleRuleMatch = css.match(
      /\.flow-node:hover \.flow-node__handle--left,[\s\S]*?\.flow-node\.flow-node--selected \.flow-node__handle--right \{([\s\S]*?)\}/
    );

    expect(sideHandleRuleMatch).not.toBeNull();
    expect(sideHandleRuleMatch[1]).toContain('opacity: 1;');
    expect(sideHandleRuleMatch[1]).toContain('pointer-events: none;');
    expect(sideHandleRuleMatch[1]).not.toContain('display: none;');
  });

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

  it('renders approved and rejected branch handles for human approval nodes', () => {
    const backendFlow = {
      id: 'flow-approval',
      name: 'Approval Flow',
      start_node: 'approval',
      nodes: [
        {
          id: 'approval',
          type: 'human_approval',
          name: 'Approval',
          config: {
            message: 'Approve or reject',
          },
          position: { x: 100, y: 100 },
        },
        {
          id: 'restart',
          type: 'agent_call',
          name: 'Restart',
          position: { x: 340, y: 100 },
        },
        {
          id: 'reject_notice',
          type: 'notification',
          name: 'Rejected',
          position: { x: 340, y: 240 },
        },
      ],
      connections: [
        {
          id: 'conn-approved',
          source_node: 'approval',
          source_port: 'approved',
          target_node: 'restart',
        },
        {
          id: 'conn-rejected',
          source_node: 'approval',
          source_port: 'rejected',
          target_node: 'reject_notice',
        },
      ],
    };

    const convertedFlow = convertBackendFlowToReactFlow(backendFlow);
    expect(convertedFlow.edges.map((edge) => edge.sourceHandle)).toEqual(['approved', 'rejected']);
    expect(convertedFlow.edges.map((edge) => edge.data.label)).toEqual(['Approve', 'Reject']);

    const approvalNode = convertedFlow.nodes.find((node) => node.id === 'approval');
    const { container } = render(
      <ReactFlowProvider>
        <BaseNode data={approvalNode.data} selected={false} />
      </ReactFlowProvider>
    );

    expect(container.querySelector('[data-handleid="approved"]')).not.toBeNull();
    expect(container.querySelector('[data-handleid="rejected"]')).not.toBeNull();
    expect(container.querySelector('[data-handleid="source"]')).not.toBeNull();
    expect(container.querySelector('[data-handleid="source-left"]')).not.toBeNull();
    expect(container.querySelector('[data-handleid="source-top"]')).not.toBeNull();
    expect(container.querySelector('[data-handleid="source-bottom"]')).not.toBeNull();
    expect(container.textContent).toContain('Approve');
    expect(container.textContent).toContain('Reject');
  });

  it('maps a generic source port to the correct human approval branch using node positions', () => {
    const backendFlow = {
      id: 'flow-approval-fallback',
      name: 'Approval Flow Fallback',
      start_node: 'approval',
      nodes: [
        {
          id: 'approval',
          type: 'human_approval',
          name: 'Approval',
          config: {
            message: 'Approve or reject',
          },
          position: { x: 100, y: 100 },
        },
        {
          id: 'restart',
          type: 'agent_call',
          name: 'Restart',
          position: { x: 360, y: 100 },
        },
        {
          id: 'reject_notice',
          type: 'notification',
          name: 'Rejected',
          position: { x: 120, y: 320 },
        },
      ],
      connections: [
        {
          id: 'conn-approved-fallback',
          source_node: 'approval',
          source_port: 'source',
          target_node: 'restart',
        },
        {
          id: 'conn-rejected-fallback',
          source_node: 'approval',
          source_port: 'source',
          target_node: 'reject_notice',
        },
      ],
    };

    const convertedFlow = convertBackendFlowToReactFlow(backendFlow);

    expect(convertedFlow.edges.map((edge) => edge.sourceHandle)).toEqual(['approved', 'rejected']);
    expect(convertedFlow.edges.map((edge) => edge.data.label)).toEqual(['Approve', 'Reject']);
  });

  it('hides node-side branch labels when the branch already has a linked edge', () => {
    const { container } = render(
      <ReactFlowProvider>
        <BaseNode
          data={{
            label: 'Approval',
            nodeType: 'human_approval',
            status: 'Idle',
            showSourceHandle: true,
            showTargetHandle: true,
            connectedSourceHandles: ['approved'],
          }}
          selected={false}
        />
      </ReactFlowProvider>
    );

    expect(container.textContent).not.toContain('Approve');
    expect(container.textContent).toContain('Reject');
    expect(container.querySelector('[data-handleid="approved"]')).not.toBeNull();
    expect(container.querySelector('[data-handleid="rejected"]')).not.toBeNull();
  });

  it('moves branch handles to the side dictated by the connected target', () => {
    const { container } = render(
      <ReactFlowProvider>
        <BaseNode
          id="approval-node"
          data={{
            label: 'Approval',
            nodeType: 'human_approval',
            status: 'Idle',
            showSourceHandle: true,
            showTargetHandle: true,
            connectedSourceHandles: ['approved', 'rejected'],
            branchSourceHandlePositions: {
              approved: 'left',
              rejected: 'top',
            },
          }}
          selected={false}
        />
      </ReactFlowProvider>
    );

    expect(
      container.querySelector('.flow-node__branch-handle--left [data-handleid="approved"]')
    ).not.toBeNull();
    expect(
      container.querySelector('.flow-node__branch-handle--top [data-handleid="rejected"]')
    ).not.toBeNull();
  });

  it('renders non-idle status content and preserves node type chip', () => {
    const { container } = render(
      <ReactFlowProvider>
        <BaseNode
          data={{
            label: 'Approval',
            nodeType: 'human_approval',
            status: 'Executing',
            showSourceHandle: true,
            showTargetHandle: true,
          }}
          selected={false}
        />
      </ReactFlowProvider>
    );

    expect(container.querySelector('.flow-node__status')).not.toBeNull();
    expect(container.querySelector('.flow-node__status-text')?.textContent).toContain('Executing');
    // type-chip is hidden when status is shown (they are mutually exclusive)
    expect(container.querySelector('.flow-node__type-chip')).toBeNull();
  });
});
