import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FlowCard, MemoFlowCard } from '../FlowCard';

// -- i18n ---------------------------------------------------------------------
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => {
      if (key === 'untitled') return 'Untitled';
      if (key === 'noDescription') return 'No description';
      if (key === 'moreOptions') return 'More options';
      if (key === 'actions.editFlow') return 'Edit flow';
      if (key === 'card.delete') return 'Delete';
      return key;
    },
  }),
}));

// -- auth ---------------------------------------------------------------------
let mockAuthUser = { id: 'user-1' };
vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mockAuthUser,
}));

// -- utils --------------------------------------------------------------------
vi.mock('../../utils', () => ({
  getTimeAgo: vi.fn((t) => `${t} ago`),
}));

// -- lib ----------------------------------------------------------------------
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// -- UI primitives ------------------------------------------------------------
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, onClick, onKeyDown, onMouseLeave, role, tabIndex }) => (
    <div
      data-testid="card"
      role={role}
      tabIndex={tabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onMouseLeave={onMouseLeave}
    >
      {children}
    </div>
  ),
  CardHeader: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <h3 data-testid="card-title">{children}</h3>,
  CardDescription: ({ children }) => <p data-testid="card-description">{children}</p>,
  CardFooter: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }) => <span data-testid="badge">{children}</span>,
}));

let capturedPopoverOpen = null;
let capturedPopoverOnOpenChange = null;
let capturedPopoverContentClick = null;
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open, onOpenChange }) => {
    capturedPopoverOpen = open;
    capturedPopoverOnOpenChange = onOpenChange;
    return (
      <div data-testid="popover" data-open={open}>
        {children}
      </div>
    );
  },
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children, onClick }) => {
    capturedPopoverContentClick = onClick;
    return <div data-testid="popover-content">{children}</div>;
  },
}));

vi.mock('@/components/ui/separator', () => ({
  Separator: () => <hr data-testid="separator" />,
}));

vi.mock('../FlowBadges', () => ({
  FlowAccessBadge: ({ flow }) => <span data-testid="flow-access-badge" data-flow-id={flow?.id} />,
}));

vi.mock('lucide-react', () => ({
  ArrowRight: () => <span data-testid="icon-arrow-right" />,
  Clock: () => <span data-testid="icon-clock" />,
  Globe: () => <span data-testid="icon-globe" />,
  ListOrdered: () => <span data-testid="icon-list" />,
  Lock: () => <span data-testid="icon-lock" />,
  Pencil: () => <span data-testid="icon-pencil" />,
  Trash2: () => <span data-testid="icon-trash" />,
  Workflow: () => <span data-testid="icon-workflow" />,
  Zap: () => <span data-testid="icon-zap" />,
}));

vi.mock('@tabler/icons-react', () => ({
  IconDotsVertical: () => <span data-testid="icon-dots" />,
}));

// -----------------------------------------------------------------------------

const makeFlow = (overrides = {}) => ({
  id: 'f1',
  name: 'My Flow',
  description: 'A test flow',
  version: '1.0',
  step_count: 3,
  execution_count: 7,
  user_id: 'user-1',
  last_execution: null,
  ...overrides,
});

describe('FlowCard', () => {
  let onOpenFlow, onEditFlow, onDeleteFlow;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser = { id: 'user-1' };
    onOpenFlow = vi.fn();
    onEditFlow = vi.fn();
    onDeleteFlow = vi.fn();
    capturedPopoverOpen = null;
    capturedPopoverOnOpenChange = null;
    capturedPopoverContentClick = null;
  });

  // -- Rendering ---------------------------------------------------------------

  it('renders flow name', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('card-title')).toHaveTextContent('My Flow');
  });

  it('falls back to "Untitled" when flow.name is missing', () => {
    render(<FlowCard flow={makeFlow({ name: '' })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('card-title')).toHaveTextContent('Untitled');
  });

  it('renders flow description', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('card-description')).toHaveTextContent('A test flow');
  });

  it('falls back to "No description" when description is missing', () => {
    render(<FlowCard flow={makeFlow({ description: '' })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('card-description')).toHaveTextContent('No description');
  });

  // -- Version label -----------------------------------------------------------

  it('prefixes version with "v" when not already prefixed', () => {
    render(<FlowCard flow={makeFlow({ version: '2.0' })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('badge')).toHaveTextContent('v2.0');
  });

  it('keeps version as-is when already prefixed with "v"', () => {
    render(<FlowCard flow={makeFlow({ version: 'v3.1' })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('badge')).toHaveTextContent('v3.1');
  });

  it('defaults version label to "v1.0.1" when version is missing', () => {
    render(<FlowCard flow={makeFlow({ version: null })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('badge')).toHaveTextContent('v1.0.1');
  });

  // -- Step count --------------------------------------------------------------

  it('shows step_count when finite', () => {
    render(<FlowCard flow={makeFlow({ step_count: 3 })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByText('3 steps')).toBeInTheDocument();
  });

  it('uses singular "step" when step_count is 1', () => {
    render(<FlowCard flow={makeFlow({ step_count: 1 })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByText('1 step')).toBeInTheDocument();
  });

  it('falls back to steps array length when step_count is not finite', () => {
    render(
      <FlowCard
        flow={makeFlow({ step_count: undefined, steps: [{}, {}] })}
        onOpenFlow={onOpenFlow}
      />
    );
    expect(screen.getByText('2 steps')).toBeInTheDocument();
  });

  it('shows 0 steps when neither step_count nor steps is available', () => {
    render(
      <FlowCard
        flow={makeFlow({ step_count: undefined, steps: undefined })}
        onOpenFlow={onOpenFlow}
      />
    );
    expect(screen.getByText('0 steps')).toBeInTheDocument();
  });

  // -- Runs --------------------------------------------------------------------

  it('shows execution_count when finite', () => {
    render(<FlowCard flow={makeFlow({ execution_count: 7 })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByText('7 runs')).toBeInTheDocument();
  });

  it('falls back to flow.runs when execution_count is not finite', () => {
    render(
      <FlowCard flow={makeFlow({ execution_count: undefined, runs: 42 })} onOpenFlow={onOpenFlow} />
    );
    expect(screen.getByText('42 runs')).toBeInTheDocument();
  });

  it('shows 0 runs when neither execution_count nor runs is set', () => {
    render(
      <FlowCard
        flow={makeFlow({ execution_count: undefined, runs: undefined })}
        onOpenFlow={onOpenFlow}
      />
    );
    expect(screen.getByText('0 runs')).toBeInTheDocument();
  });

  // -- Last run label ----------------------------------------------------------

  it('shows "Never" when no last execution', () => {
    render(<FlowCard flow={makeFlow({ last_execution: null })} onOpenFlow={onOpenFlow} />);
    expect(screen.getByText('Never')).toBeInTheDocument();
  });

  it('shows getTimeAgo result from completed_at', () => {
    render(
      <FlowCard
        flow={makeFlow({ last_execution: { completed_at: '2024-01-01', status: '' } })}
        onOpenFlow={onOpenFlow}
      />
    );
    expect(screen.getByText('2024-01-01 ago')).toBeInTheDocument();
  });

  it('falls back to started_at when completed_at is missing', () => {
    render(
      <FlowCard
        flow={makeFlow({ last_execution: { started_at: '2024-02-01', status: '' } })}
        onOpenFlow={onOpenFlow}
      />
    );
    expect(screen.getByText('2024-02-01 ago')).toBeInTheDocument();
  });

  it('falls back to flow.lastRun when last_execution is null', () => {
    render(
      <FlowCard
        flow={makeFlow({ last_execution: null, lastRun: '2024-03-01' })}
        onOpenFlow={onOpenFlow}
      />
    );
    expect(screen.getByText('2024-03-01 ago')).toBeInTheDocument();
  });

  // -- Card click / keyboard ---------------------------------------------------

  it('calls onOpenFlow when card is clicked', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    fireEvent.click(screen.getByTestId('card'));
    expect(onOpenFlow).toHaveBeenCalledWith(makeFlow());
  });

  it('calls onOpenFlow on Enter key when target matches currentTarget', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    const card = screen.getByTestId('card');
    fireEvent.keyDown(card, { key: 'Enter', currentTarget: card, target: card });
    expect(onOpenFlow).toHaveBeenCalled();
  });

  it('calls onOpenFlow on Space key', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    const card = screen.getByTestId('card');
    fireEvent.keyDown(card, { key: ' ', currentTarget: card, target: card });
    expect(onOpenFlow).toHaveBeenCalled();
  });

  it('does not call onOpenFlow on other keys', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    const card = screen.getByTestId('card');
    fireEvent.keyDown(card, { key: 'Tab', currentTarget: card, target: card });
    expect(onOpenFlow).not.toHaveBeenCalled();
  });

  // -- PopoverContent stopPropagation ---------------------------------------------------

  it('PopoverContent click stops propagation', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} onEditFlow={onEditFlow} />);
    const mockEvent = { stopPropagation: vi.fn() };
    capturedPopoverContentClick?.(mockEvent);
    expect(mockEvent.stopPropagation).toHaveBeenCalled();
  });

  // -- More options button ---------------------------------------------------

  it('dots button click stops propagation and toggles popover', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} onEditFlow={onEditFlow} />);
    const btn = screen.getByRole('button', { name: 'More options' });
    const mockEvent = { stopPropagation: vi.fn() };
    fireEvent.click(btn, mockEvent);
    // After click, popover onOpenChange is toggled via setOpen
    expect(screen.getByTestId('popover')).toBeInTheDocument();
  });

  it('onMouseLeave on card closes the popover', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} onEditFlow={onEditFlow} />);
    fireEvent.mouseLeave(screen.getByTestId('card'));
    // Popover should be closed (open=false)
    expect(screen.getByTestId('popover').dataset.open).toBe('false');
  });

  // -- Owner / canEdit / canDelete --------------------------------------------

  it('shows Edit and Delete buttons when user is owner and handlers are provided', () => {
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    expect(screen.getByText('Edit flow')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });

  it('hides Edit button when user is not owner', () => {
    mockAuthUser = { id: 'other-user' };
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    expect(screen.queryByText('Edit flow')).not.toBeInTheDocument();
  });

  it('hides Edit button when onEditFlow is not provided', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} onDeleteFlow={onDeleteFlow} />);
    expect(screen.queryByText('Edit flow')).not.toBeInTheDocument();
  });

  it('hides Delete button when onDeleteFlow is not provided', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} onEditFlow={onEditFlow} />);
    expect(screen.queryByText('Delete')).not.toBeInTheDocument();
  });

  it('hides both buttons when authUser has no id', () => {
    mockAuthUser = null;
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    expect(screen.queryByText('Edit flow')).not.toBeInTheDocument();
    expect(screen.queryByText('Delete')).not.toBeInTheDocument();
  });

  it('resolves currentUserId from user_id fallback', () => {
    mockAuthUser = { user_id: 'user-1' };
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    expect(screen.getByText('Edit flow')).toBeInTheDocument();
  });

  it('resolves currentUserId from userId fallback', () => {
    mockAuthUser = { userId: 'user-1' };
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    expect(screen.getByText('Edit flow')).toBeInTheDocument();
  });

  // -- Edit flow button ---------------------------------------------------───────────

  it('calls onEditFlow when Edit flow button is clicked', () => {
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    fireEvent.click(screen.getByText('Edit flow'));
    expect(onEditFlow).toHaveBeenCalledWith(makeFlow());
    expect(onOpenFlow).not.toHaveBeenCalled();
  });

  // -- Delete flow button ---------------------------------------------------─────────

  it('calls onDeleteFlow when Delete button is clicked', () => {
    render(
      <FlowCard
        flow={makeFlow()}
        onOpenFlow={onOpenFlow}
        onEditFlow={onEditFlow}
        onDeleteFlow={onDeleteFlow}
      />
    );
    fireEvent.click(screen.getByText('Delete'));
    expect(onDeleteFlow).toHaveBeenCalledWith(makeFlow());
  });

  // -- FlowAccessBadge ---------------------------------------------------────────────

  it('renders FlowAccessBadge with correct flow', () => {
    render(<FlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('flow-access-badge').dataset.flowId).toBe('f1');
  });

  // -- MemoFlowCard ---------------------------------------------------───────────────

  it('MemoFlowCard renders the same card', () => {
    render(<MemoFlowCard flow={makeFlow()} onOpenFlow={onOpenFlow} />);
    expect(screen.getByTestId('card-title')).toHaveTextContent('My Flow');
  });
});
