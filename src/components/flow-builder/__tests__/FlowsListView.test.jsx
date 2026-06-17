import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { FlowsListView } from '../comp/FlowsListView';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options) => options?.defaultValue || key,
  }),
}));

vi.mock('../comp/FlowCard', () => {
  const FlowCard = ({ flow, onOpenFlow }) => (
    <button type="button" onClick={() => onOpenFlow(flow)} data-testid={`flow-card-${flow.id}`}>
      {flow.name}
    </button>
  );
  return { FlowCard, MemoFlowCard: FlowCard };
});

vi.mock('../comp/CreateFlowDropdown', () => ({
  CreateFlowDropdown: ({ onCreateFlow }) => (
    <button
      type="button"
      onClick={() => onCreateFlow('scratch')}
      data-testid="create-flow-dropdown"
    >
      Create Flow
    </button>
  ),
}));

vi.mock('../comp/AnimCount', () => ({
  AnimCount: ({ to, className }) => <span className={className}>{to}</span>,
}));

vi.mock('../comp/FlowsSkeleton', () => ({
  FlowsSkeleton: () => <div data-testid="flows-skeleton" />,
}));

vi.mock('../comp/FlowStatsSkeleton', () => ({
  FlowStatsSkeleton: () => <div data-testid="flow-stats-skeleton" />,
}));

vi.mock('@/components/EmptyState', () => ({
  EmptyState: ({ title, onButtonClick, buttonLabel }) => (
    <div data-testid="empty-state">
      <span>{title}</span>
      <button type="button" onClick={onButtonClick}>
        {buttonLabel}
      </button>
    </div>
  ),
}));

vi.mock('@/assets/svg/noDataFound.svg', () => ({ default: 'no-data.svg' }));

const baseFlows = [
  { id: 'f-1', name: 'Public Flow', visibility: 'public', status: 'ok' },
  { id: 'f-2', name: 'Private Error Flow', visibility: 'private', status: 'error' },
];

function renderComponent(overrides = {}) {
  const props = {
    loading: false,
    error: '',
    hasFlows: true,
    searchQuery: '',
    setSearchQuery: vi.fn(),
    statFilter: null,
    setStatFilter: vi.fn(),
    statChipClass: () => 'chip-class',
    toggleStatFilter: vi.fn(),
    total: 2,
    publicN: 1,
    privateN: 1,
    errorN: 1,
    filteredFlows: baseFlows,
    onCreateFlow: vi.fn(),
    onOpenFlow: vi.fn(),
    ...overrides,
  };

  render(<FlowsListView {...props} />);
  return props;
}

describe('FlowsListView', () => {
  it('renders flow cards and opens selected flow', () => {
    const props = renderComponent();

    fireEvent.click(screen.getByTestId('flow-card-f-1'));

    expect(screen.getByTestId('flow-card-f-1')).toBeInTheDocument();
    expect(screen.getByTestId('flow-card-f-2')).toBeInTheDocument();
    expect(props.onOpenFlow).toHaveBeenCalledWith(baseFlows[0]);
  });

  it('updates and clears search query', () => {
    const setSearchQuery = vi.fn();
    renderComponent({ searchQuery: 'abc', setSearchQuery });

    fireEvent.change(screen.getByLabelText('Search flows'), {
      target: { value: 'updated query' },
    });
    fireEvent.click(screen.getByLabelText('Clear search'));

    expect(setSearchQuery).toHaveBeenCalledWith('updated query');
    expect(setSearchQuery).toHaveBeenCalledWith('');
  });

  it('triggers stat filter actions from toolbar chips', () => {
    const setStatFilter = vi.fn();
    const toggleStatFilter = vi.fn();
    renderComponent({ setStatFilter, toggleStatFilter });

    fireEvent.click(screen.getByTitle('Show all flows'));
    fireEvent.click(screen.getByTitle('Show public flows'));
    fireEvent.click(screen.getByTitle('Show private flows'));
    fireEvent.click(screen.getByTitle('Show flows with errors'));

    expect(setStatFilter).toHaveBeenCalledWith(null);
    expect(toggleStatFilter).toHaveBeenCalledWith('public');
    expect(toggleStatFilter).toHaveBeenCalledWith('private');
    expect(toggleStatFilter).toHaveBeenCalledWith('error');
  });

  it('shows empty state and create action when filtered list is empty', () => {
    const onCreateFlow = vi.fn();
    renderComponent({ filteredFlows: [], hasFlows: false, onCreateFlow });

    const emptyState = screen.getByTestId('empty-state');
    expect(emptyState).toBeInTheDocument();

    fireEvent.click(within(emptyState).getByRole('button', { name: 'Create Flow' }));
    expect(onCreateFlow).toHaveBeenCalled();
  });
});
