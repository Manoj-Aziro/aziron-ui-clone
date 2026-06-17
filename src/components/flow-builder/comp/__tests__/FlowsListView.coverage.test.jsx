import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { FlowsListView } from '../FlowsListView';

// i18n: return defaultValue when provided, else the key
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => {
      if (opts && typeof opts === 'object' && 'defaultValue' in opts) return opts.defaultValue;
      if (typeof opts === 'string') return opts;
      return key;
    },
  }),
}));

// lucide-react icons -> tiny stubs
vi.mock('lucide-react', () => ({
  Plus: () => <span data-testid="plus-icon" />,
  Search: () => <span data-testid="search-icon" />,
  X: () => <span data-testid="x-icon" />,
}));

// AnimCount -> simple span that exposes its target value
vi.mock('../AnimCount', () => ({
  AnimCount: ({ to, className }) => (
    <span data-testid="anim-count" className={className}>
      {to}
    </span>
  ),
}));

// CreateFlowDropdown -> button that triggers onCreateFlow
vi.mock('../CreateFlowDropdown', () => ({
  CreateFlowDropdown: ({ onCreateFlow, variant }) => (
    <button
      type="button"
      data-testid="create-flow-dropdown"
      data-variant={variant}
      onClick={() => onCreateFlow && onCreateFlow('scratch')}
    >
      Create Flow Dropdown
    </button>
  ),
}));

// FlowCard -> stub exposing flow id + all handlers
vi.mock('../FlowCard', () => ({
  FlowCard: ({
    flow,
    onOpenFlow,
    onEditFlow,
    onForkFlow,
    onDeleteFlow,
    onPublishFlow,
    onUnpublishFlow,
  }) => (
    <div data-testid={`flow-card-${flow.id}`}>
      <span>{flow.name}</span>
      <button data-testid={`open-${flow.id}`} onClick={() => onOpenFlow(flow)}>
        open
      </button>
      <button data-testid={`edit-${flow.id}`} onClick={() => onEditFlow(flow)}>
        edit
      </button>
      <button data-testid={`fork-${flow.id}`} onClick={() => onForkFlow(flow)}>
        fork
      </button>
      <button data-testid={`delete-${flow.id}`} onClick={() => onDeleteFlow(flow)}>
        delete
      </button>
      <button data-testid={`publish-${flow.id}`} onClick={() => onPublishFlow(flow)}>
        publish
      </button>
      <button data-testid={`unpublish-${flow.id}`} onClick={() => onUnpublishFlow(flow)}>
        unpublish
      </button>
    </div>
  ),
}));

vi.mock('../FlowsSkeleton', () => ({
  FlowsSkeleton: () => <div data-testid="flows-skeleton" />,
}));

vi.mock('../FlowStatsSkeleton', () => ({
  FlowStatsSkeleton: () => <div data-testid="flow-stats-skeleton" />,
}));

// EmptyState -> stub that surfaces props and fires onButtonClick
vi.mock('@/components/EmptyState', () => ({
  EmptyState: ({ title, description, buttonLabel, onButtonClick, buttonTestId }) => (
    <div data-testid="empty-state">
      <span data-testid="empty-title">{title}</span>
      <span data-testid="empty-description">{description}</span>
      {buttonLabel && (
        <button data-testid={buttonTestId || 'empty-button'} onClick={onButtonClick}>
          {buttonLabel}
        </button>
      )}
    </div>
  ),
}));

vi.mock('@/assets/svg/noDataFound.svg', () => ({ default: 'noDataFound.svg' }));

const makeFlow = (id, name) => ({ id, name: name || `Flow ${id}` });

function baseProps(overrides = {}) {
  return {
    loading: false,
    error: null,
    hasFlows: true,
    searchQuery: '',
    setSearchQuery: vi.fn(),
    statFilter: null,
    setStatFilter: vi.fn(),
    statChipClass: vi.fn((v) => `chip-${v}`),
    toggleStatFilter: vi.fn(),
    total: 5,
    publicN: 2,
    privateN: 3,
    errorN: 1,
    filteredFlows: [makeFlow(1), makeFlow(2)],
    onCreateFlow: vi.fn(),
    onOpenFlow: vi.fn(),
    onEditFlow: vi.fn(),
    onForkFlow: vi.fn(),
    onDeleteFlow: vi.fn(),
    onPublishFlow: vi.fn(),
    onUnpublishFlow: vi.fn(),
    ...overrides,
  };
}

describe('FlowsListView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('header', () => {
    it('renders heading and description', () => {
      render(<FlowsListView {...baseProps()} />);
      expect(screen.getByTestId('flows-heading')).toHaveTextContent('Flows');
      expect(
        screen.getByText('Design and automate multi-step AI workflows.')
      ).toBeInTheDocument();
    });

    it('shows search + create dropdown toolbar when hasFlows is true', () => {
      render(<FlowsListView {...baseProps({ hasFlows: true })} />);
      expect(screen.getByLabelText('Search flows')).toBeInTheDocument();
      const dropdown = screen.getByTestId('create-flow-dropdown');
      expect(dropdown).toBeInTheDocument();
      expect(dropdown).toHaveAttribute('data-variant', 'toolbar');
    });

    it('hides the search toolbar when hasFlows is false', () => {
      render(
        <FlowsListView {...baseProps({ hasFlows: false, filteredFlows: [] })} />
      );
      expect(screen.queryByLabelText('Search flows')).not.toBeInTheDocument();
      expect(screen.queryByTestId('create-flow-dropdown')).not.toBeInTheDocument();
    });
  });

  describe('search input', () => {
    it('calls setSearchQuery on change', () => {
      const setSearchQuery = vi.fn();
      render(<FlowsListView {...baseProps({ setSearchQuery })} />);
      fireEvent.change(screen.getByLabelText('Search flows'), {
        target: { value: 'hello' },
      });
      expect(setSearchQuery).toHaveBeenCalledWith('hello');
    });

    it('does not show the clear button when searchQuery is empty', () => {
      render(<FlowsListView {...baseProps({ searchQuery: '' })} />);
      expect(
        screen.queryByRole('button', { name: 'Clear search' })
      ).not.toBeInTheDocument();
    });

    it('shows clear button when searchQuery is non-empty and clears it', () => {
      const setSearchQuery = vi.fn();
      render(
        <FlowsListView {...baseProps({ searchQuery: 'abc', setSearchQuery })} />
      );
      const clearBtn = screen.getByRole('button', { name: 'Clear search' });
      expect(clearBtn).toBeInTheDocument();
      fireEvent.click(clearBtn);
      expect(setSearchQuery).toHaveBeenCalledWith('');
    });
  });

  describe('create flow dropdown', () => {
    it('forwards onCreateFlow from the toolbar dropdown', () => {
      const onCreateFlow = vi.fn();
      render(<FlowsListView {...baseProps({ onCreateFlow })} />);
      fireEvent.click(screen.getByTestId('create-flow-dropdown'));
      expect(onCreateFlow).toHaveBeenCalledWith('scratch');
    });
  });

  describe('stats toolbar', () => {
    it('renders stat chips with counts when not loading', () => {
      render(
        <FlowsListView
          {...baseProps({ total: 9, publicN: 4, privateN: 5, errorN: 2 })}
        />
      );
      const toolbar = screen.getByRole('toolbar', {
        name: 'Filter flows by visibility and error state',
      });
      const counts = within(toolbar)
        .getAllByTestId('anim-count')
        .map((el) => el.textContent);
      expect(counts).toEqual(['9', '4', '5', '2']);
      expect(screen.queryByTestId('flow-stats-skeleton')).not.toBeInTheDocument();
    });

    it('uses statChipClass for each chip variant', () => {
      const statChipClass = vi.fn((v) => `chip-${v}`);
      render(<FlowsListView {...baseProps({ statChipClass })} />);
      expect(statChipClass).toHaveBeenCalledWith(null);
      expect(statChipClass).toHaveBeenCalledWith('public');
      expect(statChipClass).toHaveBeenCalledWith('private');
      expect(statChipClass).toHaveBeenCalledWith('error');
    });

    it('calls setStatFilter(null) when clicking "all flows" chip', () => {
      const setStatFilter = vi.fn();
      render(<FlowsListView {...baseProps({ setStatFilter })} />);
      fireEvent.click(screen.getByTitle('Show all flows'));
      expect(setStatFilter).toHaveBeenCalledWith(null);
    });

    it('toggles public/private/error filters', () => {
      const toggleStatFilter = vi.fn();
      render(<FlowsListView {...baseProps({ toggleStatFilter })} />);
      fireEvent.click(screen.getByTitle('Show public flows'));
      fireEvent.click(screen.getByTitle('Show private flows'));
      fireEvent.click(screen.getByTitle('Show flows with errors'));
      expect(toggleStatFilter).toHaveBeenNthCalledWith(1, 'public');
      expect(toggleStatFilter).toHaveBeenNthCalledWith(2, 'private');
      expect(toggleStatFilter).toHaveBeenNthCalledWith(3, 'error');
    });

    it('reflects aria-pressed based on statFilter', () => {
      render(<FlowsListView {...baseProps({ statFilter: 'public' })} />);
      expect(screen.getByTitle('Show public flows')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(screen.getByTitle('Show all flows')).toHaveAttribute(
        'aria-pressed',
        'false'
      );
    });
  });

  describe('loading state', () => {
    it('shows stats skeleton and flows skeleton when loading', () => {
      render(<FlowsListView {...baseProps({ loading: true })} />);
      expect(screen.getByTestId('flow-stats-skeleton')).toBeInTheDocument();
      expect(screen.getByTestId('flows-skeleton')).toBeInTheDocument();
      // stat chips toolbar should not render while loading
      expect(
        screen.queryByRole('toolbar', {
          name: 'Filter flows by visibility and error state',
        })
      ).not.toBeInTheDocument();
    });

    it('does not show empty states, error card, or grid while loading', () => {
      render(
        <FlowsListView
          {...baseProps({ loading: true, error: 'boom', hasFlows: true, filteredFlows: [] })}
        />
      );
      expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
      expect(screen.queryByTestId('flow-card-1')).not.toBeInTheDocument();
    });
  });

  describe('empty states', () => {
    it('shows "no flows yet" empty state with create button when there are no flows', () => {
      const onCreateFlow = vi.fn();
      render(
        <FlowsListView
          {...baseProps({
            loading: false,
            error: null,
            hasFlows: false,
            filteredFlows: [],
            onCreateFlow,
          })}
        />
      );
      expect(screen.getByTestId('empty-title')).toHaveTextContent('No flows yet');
      const createBtn = screen.getByTestId('create-flow-button');
      fireEvent.click(createBtn);
      expect(onCreateFlow).toHaveBeenCalledTimes(1);
    });

    it('shows "no data found" empty state when hasFlows but filtered list is empty', () => {
      render(
        <FlowsListView
          {...baseProps({ hasFlows: true, filteredFlows: [] })}
        />
      );
      expect(screen.getByTestId('empty-title')).toHaveTextContent('No data found');
      expect(screen.getByTestId('empty-description')).toHaveTextContent(
        'Try changing your search or filters.'
      );
      // no create button in this empty state variant
      expect(screen.queryByTestId('create-flow-button')).not.toBeInTheDocument();
    });

    it('does not show the no-flows empty state when an error exists', () => {
      render(
        <FlowsListView
          {...baseProps({ error: 'failed', hasFlows: false, filteredFlows: [] })}
        />
      );
      // EmptyState for "no flows yet" is guarded by !error
      expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
    });
  });

  describe('error card', () => {
    it('renders error card with the error message', () => {
      render(
        <FlowsListView
          {...baseProps({ error: 'Something went wrong', hasFlows: false, filteredFlows: [] })}
        />
      );
      expect(screen.getByText('list.error.title')).toBeInTheDocument();
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });

    it('does not render error card when no error', () => {
      render(<FlowsListView {...baseProps({ error: null })} />);
      expect(screen.queryByText('list.error.title')).not.toBeInTheDocument();
    });
  });

  describe('flow grid', () => {
    it('renders a FlowCard for each filtered flow', () => {
      render(
        <FlowsListView
          {...baseProps({ filteredFlows: [makeFlow(1), makeFlow(2), makeFlow(3)] })}
        />
      );
      expect(screen.getByTestId('flow-card-1')).toBeInTheDocument();
      expect(screen.getByTestId('flow-card-2')).toBeInTheDocument();
      expect(screen.getByTestId('flow-card-3')).toBeInTheDocument();
    });

    it('forwards every card handler to FlowCard', () => {
      const handlers = {
        onOpenFlow: vi.fn(),
        onEditFlow: vi.fn(),
        onForkFlow: vi.fn(),
        onDeleteFlow: vi.fn(),
        onPublishFlow: vi.fn(),
        onUnpublishFlow: vi.fn(),
      };
      const flow = makeFlow(7);
      render(<FlowsListView {...baseProps({ filteredFlows: [flow], ...handlers })} />);

      fireEvent.click(screen.getByTestId('open-7'));
      fireEvent.click(screen.getByTestId('edit-7'));
      fireEvent.click(screen.getByTestId('fork-7'));
      fireEvent.click(screen.getByTestId('delete-7'));
      fireEvent.click(screen.getByTestId('publish-7'));
      fireEvent.click(screen.getByTestId('unpublish-7'));

      expect(handlers.onOpenFlow).toHaveBeenCalledWith(flow);
      expect(handlers.onEditFlow).toHaveBeenCalledWith(flow);
      expect(handlers.onForkFlow).toHaveBeenCalledWith(flow);
      expect(handlers.onDeleteFlow).toHaveBeenCalledWith(flow);
      expect(handlers.onPublishFlow).toHaveBeenCalledWith(flow);
      expect(handlers.onUnpublishFlow).toHaveBeenCalledWith(flow);
    });

    it('does not render the grid when hasFlows is false', () => {
      render(
        <FlowsListView {...baseProps({ hasFlows: false, filteredFlows: [] })} />
      );
      expect(screen.queryByTestId('flow-card-1')).not.toBeInTheDocument();
    });
  });
});
