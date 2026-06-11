import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FlowNodeDetailsSidebar } from '../FlowNodeDetailsSidebar';

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('../NodeConfigPanel', () => ({
  NodeConfigPanel: ({ node, onUpdateNode, onClose }) => (
    <div data-testid="node-config-panel" data-node-id={node?.id}>
      <button onClick={onClose}>Close</button>
      <button onClick={() => onUpdateNode({ id: node?.id })}>Update</button>
    </div>
  ),
}));

describe('FlowNodeDetailsSidebar', () => {
  const onUpdateNode = vi.fn();
  const onClose = vi.fn();

  it('returns null when both selectedNode and currentExecutingNode are null', () => {
    const { container } = render(
      <FlowNodeDetailsSidebar
        selectedNode={null}
        currentExecutingNode={null}
        onUpdateNode={onUpdateNode}
      />
    );
    expect(container.innerHTML).toBe('');
  });

  it('renders NodeConfigPanel when selectedNode is provided', () => {
    const node = { id: 'n1', data: { label: 'Test' } };
    render(
      <FlowNodeDetailsSidebar
        selectedNode={node}
        currentExecutingNode={null}
        onUpdateNode={onUpdateNode}
        onClose={onClose}
      />
    );
    expect(screen.getByTestId('node-config-panel')).toBeInTheDocument();
    expect(screen.getByTestId('node-config-panel').dataset.nodeId).toBe('n1');
  });

  it('renders execution details when only currentExecutingNode is provided', () => {
    const executing = { id: 'n2' };
    render(
      <FlowNodeDetailsSidebar
        selectedNode={null}
        currentExecutingNode={executing}
        onUpdateNode={onUpdateNode}
      />
    );
    expect(screen.getByText('Execution in progress')).toBeInTheDocument();
    expect(screen.getByText('Node execution details')).toBeInTheDocument();
    expect(screen.queryByTestId('node-config-panel')).not.toBeInTheDocument();
  });

  it('applies collapsed class when selectedNode is null but currentExecutingNode is present', () => {
    const executing = { id: 'n2' };
    const { container } = render(
      <FlowNodeDetailsSidebar
        selectedNode={null}
        currentExecutingNode={executing}
        onUpdateNode={onUpdateNode}
      />
    );
    const aside = container.querySelector('aside');
    expect(aside.className).toContain('flow-builder__sidebar--collapsed');
  });

  it('does not apply collapsed class when selectedNode is provided', () => {
    const node = { id: 'n1' };
    const { container } = render(
      <FlowNodeDetailsSidebar
        selectedNode={node}
        currentExecutingNode={null}
        onUpdateNode={onUpdateNode}
      />
    );
    const aside = container.querySelector('aside');
    expect(aside.className).not.toContain('flow-builder__sidebar--collapsed');
  });

  it('renders when both selectedNode and currentExecutingNode are provided (selectedNode takes priority)', () => {
    const node = { id: 'n1' };
    const executing = { id: 'n2' };
    render(
      <FlowNodeDetailsSidebar
        selectedNode={node}
        currentExecutingNode={executing}
        onUpdateNode={onUpdateNode}
      />
    );
    expect(screen.getByTestId('node-config-panel')).toBeInTheDocument();
    expect(screen.queryByText('Execution in progress')).not.toBeInTheDocument();
  });

  it('passes onUpdateNode and onClose to NodeConfigPanel', () => {
    const node = { id: 'n1' };
    render(
      <FlowNodeDetailsSidebar
        selectedNode={node}
        currentExecutingNode={null}
        onUpdateNode={onUpdateNode}
        onClose={onClose}
      />
    );
    screen.getByText('Close').click();
    expect(onClose).toHaveBeenCalled();

    screen.getByText('Update').click();
    expect(onUpdateNode).toHaveBeenCalledWith({ id: 'n1' });
  });
});
