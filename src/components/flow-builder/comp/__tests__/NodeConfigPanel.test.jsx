import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { NodeConfigPanel, MemoNodeConfigPanel } from '../NodeConfigPanel';

// -- UI primitives (passthrough) ---------------------------------------------
vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input data-testid="ui-input" {...props} />,
}));
vi.mock('@/components/ui/label', () => ({
  Label: ({ children, ...p }) => <label {...p}>{children}</label>,
}));
vi.mock('@/components/ui/textarea', () => ({
  Textarea: (props) => <textarea data-testid="ui-textarea" {...props} />,
}));
vi.mock('@/components/ui/separator', () => ({
  Separator: () => <hr data-testid="separator" />,
}));
vi.mock('@/lib/utils', () => ({ cn: (...args) => args.filter(Boolean).join(' ') }));

// -- Icons --------------------------------------------------------------------
vi.mock('@tabler/icons-react', () => ({
  IconChevronDown: () => <span data-testid="chevron-down" />,
  IconChevronUp: () => <span data-testid="chevron-up" />,
  IconBook2: () => <span data-testid="book-icon" />,
  IconX: () => <span data-testid="x-icon" />,
}));

// -- node-library -------------------------------------------------------------
vi.mock('../../node-library', () => {
  const LibIcon = () => <span data-testid="lib-icon" />;
  return {
    NODE_LIBRARY_MAP: {
      output: { icon: LibIcon, category: 'Output' },
    },
  };
});

// -- agent icon ---------------------------------------------------------------
vi.mock('../../../agent-icon', () => ({
  AgentIcon: ({ avatar }) => <span data-testid="agent-icon">{avatar?.alt}</span>,
}));

// -- utils (icon helpers) -----------------------------------------------------
vi.mock('../../utils', () => {
  const FallbackIcon = () => <span data-testid="fallback-icon" />;
  return {
    FALLBACK_ICONS: [FallbackIcon, FallbackIcon, FallbackIcon],
    ICON_ACCENTS: ['#111111', '#222222', '#333333'],
    getHashedIconIndex: vi.fn(() => 0),
    getHashedAccentIndex: vi.fn(() => 0),
  };
});

// -- execution payload --------------------------------------------------------
vi.mock('@/components/flow/FlowExecutionPayloadSections', () => ({
  FlowExecutionPayloadSections: ({ isFailed, isStreaming }) => (
    <div
      data-testid="payload-sections"
      data-failed={String(isFailed)}
      data-streaming={String(isStreaming)}
    />
  ),
}));

let mockHasExecutionPayload = false;
vi.mock('@/utils/flow-execution-payload', () => ({
  resolveExecutionPayloadSections: vi.fn(() => ({
    hasExecutionPayload: mockHasExecutionPayload,
  })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockHasExecutionPayload = false;
});

describe('NodeConfigPanel', () => {
  it('renders empty placeholder when no node is given', () => {
    render(<NodeConfigPanel node={null} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('Select a node to configure')).toBeInTheDocument();
  });

  it('renders a basic node header with default status badge (idle)', () => {
    render(
      <NodeConfigPanel
        node={{ id: 'n1', data: { label: 'My Node', nodeType: 'output' } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('My Node')).toBeInTheDocument();
    expect(screen.getByText('Idle')).toBeInTheDocument();
    expect(screen.getByText('Output')).toBeInTheDocument();
  });

  it('falls back to Untitled Node label and Node category', () => {
    render(
      <NodeConfigPanel
        node={{ id: 'n2', data: { nodeType: 'unknown_type' } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Untitled Node')).toBeInTheDocument();
    expect(screen.getByText('Node')).toBeInTheDocument();
  });

  it('renders agent node with avatar and AI Agent category', () => {
    render(
      <NodeConfigPanel
        node={{
          id: 'a1',
          data: {
            nodeType: 'agent',
            agentName: 'Helper',
            agentAvatar: { alt: 'H' },
            nodeIndex: 4,
          },
        }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByTestId('agent-icon')).toBeInTheDocument();
    expect(screen.getByText('Helper')).toBeInTheDocument();
    expect(screen.getByText('AI Agent')).toBeInTheDocument();
  });

  it('renders agent node falling back to "Agent" name without avatar', () => {
    render(
      <NodeConfigPanel
        node={{ id: 'a2', data: { nodeType: 'agent', nodeIndex: 5 } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Agent')).toBeInTheDocument();
    expect(screen.getByTestId('fallback-icon')).toBeInTheDocument();
  });

  it.each([
    ['executing', 'Executing'],
    ['completed', 'Completed'],
    ['failed', 'Failed'],
    ['error', 'Error'],
  ])('renders %s status badge', (status, label) => {
    render(
      <NodeConfigPanel
        node={{ id: `s-${status}`, data: { nodeType: 'output', status } }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    render(
      <NodeConfigPanel
        node={{ id: 'n3', data: { nodeType: 'output' } }}
        onUpdateNode={vi.fn()}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByLabelText('Close node details'));
    expect(onClose).toHaveBeenCalled();
  });

  it('does not render a close button without onClose', () => {
    render(
      <NodeConfigPanel node={{ id: 'n4', data: { nodeType: 'output' } }} onUpdateNode={vi.fn()} />
    );
    expect(screen.queryByLabelText('Close node details')).not.toBeInTheDocument();
  });

  it('renders execution payload section when present', () => {
    mockHasExecutionPayload = true;
    render(
      <NodeConfigPanel
        node={{
          id: 'n5',
          data: {
            nodeType: 'output',
            status: 'failed',
            executionDetails: { nodeInput: { a: 1 }, nodeOutput: { b: 2 } },
          },
        }}
        onUpdateNode={vi.fn()}
      />
    );
    const sections = screen.getByTestId('payload-sections');
    expect(sections).toBeInTheDocument();
    expect(sections.getAttribute('data-failed')).toBe('true');
  });

  it('marks payload streaming when status is streaming', () => {
    mockHasExecutionPayload = true;
    render(
      <NodeConfigPanel
        node={{
          id: 'n6',
          data: {
            nodeType: 'output',
            status: 'streaming',
            executionDetails: { nodeInput: {}, nodeOutput: {} },
          },
        }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByTestId('payload-sections').getAttribute('data-streaming')).toBe('true');
  });

  it('shows config section when node has input fields and toggles it', () => {
    render(
      <NodeConfigPanel
        node={{
          id: 'cfg1',
          data: {
            nodeType: 'output',
            inputs: { a: { type: 'string' } },
            config: { operation: 'add', formula: 'x', timeout: 1000 },
          },
        }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Configuration')).toBeInTheDocument();
    expect(screen.getByText('Operation')).toBeInTheDocument();

    // Collapse the config section
    fireEvent.click(screen.getByText('Configuration'));
    expect(screen.queryByText('Operation')).not.toBeInTheDocument();
  });

  it('renders the condition field for if_else nodes', () => {
    render(
      <NodeConfigPanel
        node={{
          id: 'if1',
          data: {
            nodeType: 'if_else',
            outputs: { result: { type: 'boolean' } },
            config: {},
          },
        }}
        onUpdateNode={vi.fn()}
      />
    );
    expect(screen.getByText('Condition')).toBeInTheDocument();
  });

  it('calls onUpdateNode for each config field change', () => {
    const onUpdateNode = vi.fn();
    render(
      <NodeConfigPanel
        node={{
          id: 'cfg2',
          data: {
            nodeType: 'if_else',
            inputs: { a: {} },
            config: {},
          },
        }}
        onUpdateNode={onUpdateNode}
      />
    );

    const textareas = screen.getAllByTestId('ui-textarea');
    // condition + formula
    fireEvent.change(textareas[0], { target: { value: 'cond' } });
    fireEvent.change(textareas[1], { target: { value: 'a + b' } });

    const inputs = screen.getAllByTestId('ui-input');
    // operation + timeout
    fireEvent.change(inputs[0], { target: { value: 'multiply' } });
    fireEvent.change(inputs[1], { target: { value: '5000' } });
    // timeout with NaN -> falls back to 30000
    fireEvent.change(inputs[1], { target: { value: 'notanumber' } });

    expect(onUpdateNode).toHaveBeenCalledTimes(5);
    const lastCall = onUpdateNode.mock.calls.at(-1)[0];
    expect(lastCall.data.config.timeout).toBe(30000);
  });

  it('does not render config section when there are no input/output fields', () => {
    render(
      <NodeConfigPanel node={{ id: 'noc', data: { nodeType: 'output' } }} onUpdateNode={vi.fn()} />
    );
    expect(screen.queryByText('Configuration')).not.toBeInTheDocument();
  });

  it('exports a memoized variant', () => {
    render(<MemoNodeConfigPanel node={null} onUpdateNode={vi.fn()} />);
    expect(screen.getByText('Select a node to configure')).toBeInTheDocument();
  });
});
