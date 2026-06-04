import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BaseNode, AddableEdge, nodeTypes, edgeTypes } from '../FlowNodes';

// ── @xyflow/react ─────────────────────────────────────────────────────────────
const mockUpdateNodeInternals = vi.fn();
vi.mock('@xyflow/react', () => ({
  Handle: ({ type, id, position, className }) => (
    <div data-testid={`handle-${type}-${id}`} data-position={position} className={className} />
  ),
  Position: { Left: 'left', Right: 'right', Top: 'top', Bottom: 'bottom' },
  BaseEdge: ({ id, path, markerEnd, style }) => (
    <path data-testid="base-edge" id={id} d={path} markerEnd={markerEnd} style={style} />
  ),
  getBezierPath: vi.fn(() => ['M0 0 L100 100', 50, 50]),
  useUpdateNodeInternals: () => mockUpdateNodeInternals,
}));

// ── @tabler/icons-react ───────────────────────────────────────────────────────
vi.mock('@tabler/icons-react', () => ({
  IconBook2: () => <span data-testid="icon-book2" />,
  IconPlus: () => <span data-testid="icon-plus" />,
  IconTrash: () => <span data-testid="icon-trash" />,
  IconPlayerPlay: () => <span data-testid="icon-play" />,
  IconCopyPlus: () => <span data-testid="icon-copy" />,
  IconBrain: () => <span data-testid="icon-brain" />,
}));

// ── utils ─────────────────────────────────────────────────────────────────────
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('../../utils', () => ({
  BRANCH_HANDLE_POSITION_MAP: { right: 'right', bottom: 'bottom', left: 'left', top: 'top' },
  FALLBACK_ICONS: [() => <span data-testid="fallback-icon" />],
  getHashedAccentIndex: vi.fn(() => 0),
  getHashedIconIndex: vi.fn(() => 0),
  ICON_ACCENTS: ['#ff0000'],
}));

// ── node-library ──────────────────────────────────────────────────────────────
vi.mock('../../node-library', () => ({
  NODE_LIBRARY_MAP: {
    api_call: { icon: () => <span data-testid="icon-api-call" />, category: 'Integration' },
  },
}));

// ── AgentIcon ─────────────────────────────────────────────────────────────────
vi.mock('../../../agent-icon', () => ({
  AgentIcon: ({ avatar }) => <img data-testid="agent-icon" src={avatar} alt="agent" />,
}));

// ─────────────────────────────────────────────────────────────────────────────

const makeData = (overrides = {}) => ({
  label: 'My Node',
  nodeType: 'api_call',
  status: undefined,
  showTargetHandle: false,
  showSourceHandle: false,
  ...overrides,
});

describe('BaseNode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── Rendering ──────────────────────────────────────────────────────────────

  it('renders the node label', () => {
    render(<BaseNode id="n1" data={makeData({ label: 'Step 1' })} selected={false} />);
    expect(screen.getByText('Step 1')).toBeInTheDocument();
  });

  it('applies selected class when selected=true', () => {
    const { container } = render(<BaseNode id="n1" data={makeData()} selected />);
    expect(container.firstChild.className).toContain('flow-node--selected');
  });

  it('does not apply selected class when selected=false', () => {
    const { container } = render(<BaseNode id="n1" data={makeData()} selected={false} />);
    expect(container.firstChild.className).not.toContain('flow-node--selected');
  });

  it('sets data-node-type attribute', () => {
    const { container } = render(<BaseNode id="n1" data={makeData({ nodeType: 'api_call' })} />);
    expect(container.firstChild.dataset.nodeType).toBe('api_call');
  });

  // ── nodeTypeLabel ──────────────────────────────────────────────────────────

  it('shows "AI Agent" type chip for agent nodeType', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'agent', agentName: 'Bot' })} />);
    expect(screen.getByText('AI Agent')).toBeInTheDocument();
  });

  it('shows "Approval" type chip for human_approval nodeType', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'human_approval' })} />);
    expect(screen.getByText('Approval')).toBeInTheDocument();
  });

  it('shows "Condition" type chip for if_else nodeType', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'if_else' })} />);
    expect(screen.getByText('Condition')).toBeInTheDocument();
  });

  it('shows library category from NODE_LIBRARY_MAP', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'api_call' })} />);
    expect(screen.getByText('Integration')).toBeInTheDocument();
  });

  it('shows "Flow" when nodeType not in library', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'unknown_type' })} />);
    expect(screen.getByText('Flow')).toBeInTheDocument();
  });

  // ── Status ─────────────────────────────────────────────────────────────────

  it('does not show status when status is "Idle"', () => {
    render(<BaseNode id="n1" data={makeData({ status: 'Idle' })} />);
    expect(screen.queryByText('Idle')).not.toBeInTheDocument();
    expect(screen.getByText('Integration')).toBeInTheDocument();
  });

  it('shows status label when status is not idle', () => {
    render(<BaseNode id="n1" data={makeData({ status: 'Completed' })} />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
  });

  it('shows "Executing" status with dots', () => {
    render(<BaseNode id="n1" data={makeData({ status: 'Executing' })} />);
    expect(screen.getByText('Executing')).toBeInTheDocument();
  });

  // ── Icon ───────────────────────────────────────────────────────────────────

  it('uses library icon when available', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'api_call' })} />);
    expect(screen.getByTestId('icon-api-call')).toBeInTheDocument();
  });

  it('uses data.icon when provided', () => {
    const CustomIcon = () => <span data-testid="custom-icon" />;
    render(<BaseNode id="n1" data={makeData({ icon: CustomIcon })} />);
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument();
  });

  it('renders fallback icon when no icon in data or library', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'unknown_type' })} />);
    expect(screen.getByTestId('fallback-icon')).toBeInTheDocument();
  });

  it('renders IconBrain for agent without avatar', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'agent' })} />);
    expect(screen.getByTestId('icon-brain')).toBeInTheDocument();
  });

  it('renders AgentIcon for agent with avatar', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'agent', agentAvatar: 'avatar.png' })} />);
    expect(screen.getByTestId('agent-icon')).toHaveAttribute('src', 'avatar.png');
  });

  it('shows agentName for agent node', () => {
    render(
      <BaseNode id="n1" data={makeData({ nodeType: 'agent', agentName: 'My Agent' })} />
    );
    expect(screen.getByText('My Agent')).toBeInTheDocument();
  });

  it('shows "Agent" when agentName is missing', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'agent' })} />);
    expect(screen.getByText('Agent')).toBeInTheDocument();
  });

  // ── Target handles ─────────────────────────────────────────────────────────

  it('renders target handles when showTargetHandle=true', () => {
    render(<BaseNode id="n1" data={makeData({ showTargetHandle: true })} />);
    expect(screen.getByTestId('handle-target-target')).toBeInTheDocument();
  });

  it('does not render target handles when showTargetHandle=false', () => {
    render(<BaseNode id="n1" data={makeData({ showTargetHandle: false })} />);
    expect(screen.queryByTestId('handle-target-target')).not.toBeInTheDocument();
  });

  // ── Source handles ─────────────────────────────────────────────────────────

  it('renders source handles when showSourceHandle=true', () => {
    render(<BaseNode id="n1" data={makeData({ showSourceHandle: true })} />);
    expect(screen.getByTestId('handle-source-source')).toBeInTheDocument();
  });

  it('does not render source handles when showSourceHandle=false', () => {
    render(<BaseNode id="n1" data={makeData({ showSourceHandle: false })} />);
    expect(screen.queryByTestId('handle-source-source')).not.toBeInTheDocument();
  });

  // ── Branch handles (if_else) ───────────────────────────────────────────────

  it('renders if_else branch handles with True/False labels', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({ nodeType: 'if_else', showSourceHandle: true })}
      />
    );
    expect(screen.getByText('True')).toBeInTheDocument();
    expect(screen.getByText('False')).toBeInTheDocument();
  });

  it('hides branch label when handle is connected', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({
          nodeType: 'if_else',
          showSourceHandle: true,
          connectedSourceHandles: ['true'],
        })}
      />
    );
    expect(screen.queryByText('True')).not.toBeInTheDocument();
    expect(screen.getByText('False')).toBeInTheDocument();
  });

  it('renders human_approval branch handles with Approve/Reject labels', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({ nodeType: 'human_approval', showSourceHandle: true })}
      />
    );
    expect(screen.getByText('Approve')).toBeInTheDocument();
    expect(screen.getByText('Reject')).toBeInTheDocument();
  });

  // ── Action buttons ─────────────────────────────────────────────────────────

  it('renders action buttons when onDelete is provided', () => {
    render(<BaseNode id="n1" data={makeData({ onDelete: vi.fn() })} />);
    expect(screen.getByTitle('Delete node')).toBeInTheDocument();
    expect(screen.getByTitle('Duplicate node')).toBeInTheDocument();
    expect(screen.getByTitle('Run node')).toBeInTheDocument();
  });

  it('does not render action buttons when onDelete is missing', () => {
    render(<BaseNode id="n1" data={makeData()} />);
    expect(screen.queryByTitle('Delete node')).not.toBeInTheDocument();
  });

  it('calls data.onDelete when delete button is clicked', () => {
    const onDelete = vi.fn();
    render(<BaseNode id="n1" data={makeData({ onDelete })} />);
    fireEvent.click(screen.getByTitle('Delete node'));
    expect(onDelete).toHaveBeenCalled();
  });

  it('calls data.onCopy when duplicate button is clicked', () => {
    const onCopy = vi.fn();
    render(<BaseNode id="n1" data={makeData({ onDelete: vi.fn(), onCopy })} />);
    fireEvent.click(screen.getByTitle('Duplicate node'));
    expect(onCopy).toHaveBeenCalled();
  });

  it('calls data.onPlay when run button is clicked', () => {
    const onPlay = vi.fn();
    render(<BaseNode id="n1" data={makeData({ onDelete: vi.fn(), onPlay })} />);
    fireEvent.click(screen.getByTitle('Run node'));
    expect(onPlay).toHaveBeenCalled();
  });

  // ── Branch add buttons ─────────────────────────────────────────────────────

  it('renders add-left branch button when onAddBranchLeft is set and not starter', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({ onAddBranchLeft: vi.fn(), isStarter: false })}
      />
    );
    expect(screen.getByTitle('Add branch from left')).toBeInTheDocument();
  });

  it('hides add-left branch button when isStarter is true', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({ onAddBranchLeft: vi.fn(), isStarter: true })}
      />
    );
    expect(screen.queryByTitle('Add branch from left')).not.toBeInTheDocument();
  });

  it('calls data.onAddBranchLeft when left branch button clicked', () => {
    const onAddBranchLeft = vi.fn();
    render(
      <BaseNode
        id="n1"
        data={makeData({ onAddBranchLeft, isStarter: false })}
      />
    );
    fireEvent.click(screen.getByTitle('Add branch from left'));
    expect(onAddBranchLeft).toHaveBeenCalled();
  });

  it('renders add-right branch button when onAddBranchRight is set and not terminal', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({ onAddBranchRight: vi.fn(), isTerminal: false })}
      />
    );
    expect(screen.getByTitle('Add branch to right')).toBeInTheDocument();
  });

  it('hides add-right branch button when isTerminal is true', () => {
    render(
      <BaseNode
        id="n1"
        data={makeData({ onAddBranchRight: vi.fn(), isTerminal: true })}
      />
    );
    expect(screen.queryByTitle('Add branch to right')).not.toBeInTheDocument();
  });

  it('calls data.onAddBranchRight when right branch button clicked', () => {
    const onAddBranchRight = vi.fn();
    render(
      <BaseNode
        id="n1"
        data={makeData({ onAddBranchRight, isTerminal: false })}
      />
    );
    fireEvent.click(screen.getByTitle('Add branch to right'));
    expect(onAddBranchRight).toHaveBeenCalled();
  });

  // ── fallback icon with nodeIndex variation ─────────────────────────────────

  it('renders with nodeIndex for icon variation', () => {
    render(<BaseNode id="n1" data={makeData({ nodeType: 'unknown', nodeIndex: 3 })} />);
    expect(screen.getByTestId('fallback-icon')).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('AddableEdge', () => {
  const edgeProps = {
    id: 'e1',
    sourceX: 0,
    sourceY: 0,
    targetX: 100,
    targetY: 100,
    sourcePosition: 'right',
    targetPosition: 'left',
    style: {},
    data: {},
  };

  it('renders a BaseEdge', () => {
    render(
      <svg>
        <AddableEdge {...edgeProps} />
      </svg>
    );
    expect(screen.getByTestId('base-edge')).toBeInTheDocument();
  });

  it('applies executing styles and animation when status is "executing"', () => {
    render(
      <svg>
        <AddableEdge {...edgeProps} data={{ status: 'executing' }} />
      </svg>
    );
    const g = screen.getByTestId('base-edge').closest('g');
    expect(g.dataset.status).toBe('executing');
    expect(g.className.baseVal).toContain('flow-builder__addable-edge--executing');
  });

  it('applies completed stroke color when status is "completed"', () => {
    render(
      <svg>
        <AddableEdge {...edgeProps} data={{ status: 'completed' }} />
      </svg>
    );
    const g = screen.getByTestId('base-edge').closest('g');
    expect(g.dataset.status).toBe('completed');
  });

  it('applies failed stroke color when status is "failed"', () => {
    render(
      <svg>
        <AddableEdge {...edgeProps} data={{ status: 'failed' }} />
      </svg>
    );
    const g = screen.getByTestId('base-edge').closest('g');
    expect(g.dataset.status).toBe('failed');
  });

  it('defaults to idle status when data.status is missing', () => {
    render(
      <svg>
        <AddableEdge {...edgeProps} data={undefined} />
      </svg>
    );
    const g = screen.getByTestId('base-edge').closest('g');
    expect(g.dataset.status).toBe('idle');
  });

  it('renders a marker with unique id based on status and edge id', () => {
    const { container } = render(
      <svg>
        <AddableEdge {...edgeProps} data={{ status: 'completed' }} />
      </svg>
    );
    const marker = container.querySelector('marker');
    expect(marker.id).toBe('arrow-completed-e1');
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('nodeTypes and edgeTypes exports', () => {
  it('nodeTypes contains "base-node"', () => {
    expect(nodeTypes).toHaveProperty('base-node');
    expect(nodeTypes['base-node']).toBe(BaseNode);
  });

  it('edgeTypes contains "addable-edge"', () => {
    expect(edgeTypes).toHaveProperty('addable-edge');
    expect(edgeTypes['addable-edge']).toBe(AddableEdge);
  });
});
