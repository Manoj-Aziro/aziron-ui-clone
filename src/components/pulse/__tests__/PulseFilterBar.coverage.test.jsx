import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';

import PulseFilterBar from '@/components/pulse/PulseFilterBar';
import { emptyFilters } from '@/lib/pulse/filters';

// Render the Radix popover content inline so the MultiSelect internals are always
// in the DOM without needing portal/pointer interactions that jsdom doesn't support.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, onOpenChange }) => (
    <div data-testid="popover">
      {/* expose onOpenChange so we can exercise the open/close handler that
          resets the search query */}
      <button type="button" data-testid="popover-open" onClick={() => onOpenChange?.(true)}>
        open
      </button>
      <button type="button" data-testid="popover-close" onClick={() => onOpenChange?.(false)}>
        close
      </button>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

// Mock tabs. PulseFilterBar wires onValueChange on the <Tabs> root, so we expose a
// hidden control button that invokes it, letting us exercise the type-change handler.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children, value, onValueChange }) => (
    <div data-testid="tabs" data-value={value}>
      <button
        type="button"
        data-testid="tabs-set-pr"
        onClick={() => onValueChange('pull_request')}
      >
        set-pr
      </button>
      {children}
    </div>
  ),
  TabsList: ({ children }) => <div role="tablist">{children}</div>,
  TabsTrigger: ({ children, value }) => (
    <button type="button" role="tab" data-tab-value={value}>
      {children}
    </button>
  ),
}));

function makeFilters(overrides = {}) {
  return { ...emptyFilters(), ...overrides };
}

/**
 * Stateful harness: a real setFilters backed by useState so controlled inputs
 * (search box) and functional updates behave like production. Exposes the latest
 * filters via a ref-like callback for assertions.
 */
function Harness({ initial, onFilters, ...rest }) {
  const [filters, setFilters] = useState(initial || emptyFilters());
  const wrappedSet = (updater) => {
    setFilters((cur) => {
      const next = typeof updater === 'function' ? updater(cur) : updater;
      onFilters?.(next);
      return next;
    });
  };
  return <PulseFilterBar filters={filters} setFilters={wrappedSet} {...rest} />;
}

function setupStateful(props = {}) {
  const onFilters = vi.fn();
  const onViewChange = vi.fn();
  const utils = render(
    <Harness
      initial={props.filters}
      onFilters={onFilters}
      repoOptions={props.repoOptions ?? ['repo-a', 'repo-b']}
      view={props.view ?? 'board'}
      onViewChange={onViewChange}
      shown={props.shown ?? 5}
      total={props.total}
    />
  );
  const last = () => onFilters.mock.calls.at(-1)?.[0];
  return { onFilters, onViewChange, last, ...utils };
}

// Some assertions only need to inspect the functional updater passed to setFilters
// synchronously (before React resets controlled inputs). For those we use a plain mock.
function setupMock(props = {}) {
  const setFilters = vi.fn();
  const onViewChange = vi.fn();
  const filters = props.filters || makeFilters();
  const utils = render(
    <PulseFilterBar
      filters={filters}
      setFilters={setFilters}
      repoOptions={props.repoOptions ?? ['repo-a', 'repo-b']}
      view={props.view ?? 'board'}
      onViewChange={onViewChange}
      shown={props.shown ?? 5}
      total={props.total}
    />
  );
  return { setFilters, onViewChange, filters, ...utils };
}

describe('PulseFilterBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the type tabs', () => {
    setupMock();
    const tablist = screen.getByRole('tablist');
    expect(within(tablist).getByText('All')).toBeInTheDocument();
    expect(within(tablist).getByText('PRs')).toBeInTheDocument();
    expect(within(tablist).getByText('Issues')).toBeInTheDocument();
    expect(within(tablist).getByText('Incidents')).toBeInTheDocument();
  });

  it('changes filters.type via the Tabs onValueChange handler', () => {
    const { last } = setupStateful();
    fireEvent.click(screen.getByTestId('tabs-set-pr'));
    expect(last().type).toBe('pull_request');
  });

  it('renders MultiSelect labels for Repos, Status, and Severity', () => {
    setupMock();
    expect(screen.getAllByText('Repos').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Status').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Severity').length).toBeGreaterThan(0);
  });

  it('renders repo options from repoOptions and toggles a repo on (adds to set)', () => {
    const { last } = setupStateful({ repoOptions: ['alpha', 'beta'] });
    fireEvent.click(screen.getByText('alpha'));
    expect(last().repos.has('alpha')).toBe(true);
  });

  it('toggleSet removes a value that is already selected', () => {
    const { setFilters } = setupMock({
      filters: makeFilters({ repos: new Set(['alpha']) }),
      repoOptions: ['alpha'],
    });
    const optionButtons = screen.getAllByText('alpha');
    fireEvent.click(optionButtons[optionButtons.length - 1]);
    expect(setFilters).toHaveBeenCalled();
    const updater = setFilters.mock.calls[0][0];
    const result = updater({ repos: new Set(['alpha']) });
    expect(result.repos.has('alpha')).toBe(false);
  });

  it('renders the status options inside the Status MultiSelect', () => {
    setupMock();
    expect(screen.getByText('new')).toBeInTheDocument();
    expect(screen.getByText('queued')).toBeInTheDocument();
    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('failed')).toBeInTheDocument();
  });

  it('renders the severity options inside the Severity MultiSelect', () => {
    setupMock();
    expect(screen.getByText('P0')).toBeInTheDocument();
    expect(screen.getByText('Unprioritized')).toBeInTheDocument();
  });

  it('shows a count badge and Clear button when a set has selections, and clears it', () => {
    const { setFilters } = setupMock({
      filters: makeFilters({ statuses: new Set(['new', 'failed']) }),
    });
    const clearBtn = screen.getByText(/Clear \(2\)/);
    fireEvent.click(clearBtn);
    expect(setFilters).toHaveBeenCalledTimes(1);
    const updater = setFilters.mock.calls[0][0];
    const result = updater({ statuses: new Set(['new', 'failed']) });
    expect(result.statuses.size).toBe(0);
  });

  it('renders the active check indicator and Clear (1) for a selected severity', () => {
    setupMock({
      filters: makeFilters({ severities: new Set(['P0']) }),
    });
    // P0 appears both as an option (in the popover) and as a chip; use getAllByText.
    expect(screen.getAllByText('P0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Clear \(1\)/)).toBeInTheDocument();
  });

  it('filters searchable repo options by the search query', () => {
    setupMock({ repoOptions: ['frontend', 'backend', 'infra'] });
    const searchInput = screen.getByPlaceholderText(/Search repos/i);
    expect(screen.getByText('frontend')).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: 'front' } });
    expect(screen.getByText('frontend')).toBeInTheDocument();
    expect(screen.queryByText('backend')).not.toBeInTheDocument();
    expect(screen.queryByText('infra')).not.toBeInTheDocument();
  });

  it('shows "No matches" when search query matches nothing', () => {
    setupMock({ repoOptions: ['frontend'] });
    const searchInput = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(searchInput, { target: { value: 'zzz-nope' } });
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('shows "No options" when a MultiSelect has no options at all', () => {
    setupMock({ repoOptions: [] });
    expect(screen.getByText('No options')).toBeInTheDocument();
  });

  it('updates the main search query input (stateful)', () => {
    const { last } = setupStateful();
    const input = screen.getByPlaceholderText('Search title, repo, author…');
    fireEvent.change(input, { target: { value: 'hello' } });
    expect(last().q).toBe('hello');
  });

  it('renders the item count without total when total is not a number', () => {
    setupMock({ shown: 7, total: undefined });
    expect(screen.getByText(/7\s*items/)).toBeInTheDocument();
  });

  it('renders the item count with total when total differs from shown', () => {
    setupMock({ shown: 3, total: 10 });
    expect(screen.getByText(/3 \/ 10 items/)).toBeInTheDocument();
  });

  it('omits the total fraction when total equals shown', () => {
    setupMock({ shown: 4, total: 4 });
    const node = screen.getByText(/4\s*items/);
    expect(node.textContent).not.toMatch(/\//);
  });

  it('switches to board view', () => {
    const { onViewChange } = setupMock({ view: 'list' });
    fireEvent.click(screen.getByText('Board'));
    expect(onViewChange).toHaveBeenCalledWith('board');
  });

  it('switches to list view', () => {
    const { onViewChange } = setupMock({ view: 'board' });
    fireEvent.click(screen.getByText('List'));
    expect(onViewChange).toHaveBeenCalledWith('list');
  });

  it('does not render the chips row when no filters are active', () => {
    setupMock();
    expect(screen.queryByText('Clear all')).not.toBeInTheDocument();
  });

  it('renders a type chip and removes it (resets type to all)', () => {
    const { setFilters } = setupMock({
      filters: makeFilters({ type: 'issue' }),
    });
    const chip = screen.getByRole('button', { name: /Issues/ });
    fireEvent.click(chip);
    expect(setFilters).toHaveBeenCalledTimes(1);
    const updater = setFilters.mock.calls[0][0];
    expect(updater({ type: 'issue', q: 'x' })).toEqual({ type: 'all', q: 'x' });
  });

  it('falls back to the raw type value when not in ITEM_TYPE_FILTERS', () => {
    setupMock({ filters: makeFilters({ type: 'mystery' }) });
    expect(screen.getByRole('button', { name: /mystery/ })).toBeInTheDocument();
  });

  it('renders repo / status / severity chips and a search chip', () => {
    setupMock({
      filters: makeFilters({
        repos: new Set(['r1']),
        statuses: new Set(['new']),
        severities: new Set(['P1']),
        q: 'term',
      }),
    });
    expect(screen.getByText('Clear all')).toBeInTheDocument();
    expect(screen.getByText(/term/)).toBeInTheDocument();
  });

  it('removes a repo chip via toggleSet', () => {
    const { setFilters } = setupMock({
      filters: makeFilters({ repos: new Set(['r1']) }),
      repoOptions: [],
    });
    const chip = screen.getByRole('button', { name: /r1/ });
    fireEvent.click(chip);
    expect(setFilters).toHaveBeenCalledTimes(1);
    const updater = setFilters.mock.calls[0][0];
    const result = updater({ repos: new Set(['r1']) });
    expect(result.repos.has('r1')).toBe(false);
  });

  it('removes a search chip and resets q', () => {
    const { setFilters } = setupMock({ filters: makeFilters({ q: 'find' }) });
    const chip = screen.getByRole('button', { name: /find/ });
    fireEvent.click(chip);
    const updater = setFilters.mock.calls[0][0];
    expect(updater({ q: 'find', type: 'all' })).toEqual({ q: '', type: 'all' });
  });

  it('clears all filters via the Clear all button', () => {
    const { setFilters } = setupMock({ filters: makeFilters({ q: 'x' }) });
    fireEvent.click(screen.getByText('Clear all'));
    expect(setFilters).toHaveBeenCalledTimes(1);
    const arg = setFilters.mock.calls[0][0];
    expect(arg).toEqual(emptyFilters());
  });

  it('clears a MultiSelect set via its inline Clear button (statuses)', () => {
    const { last } = setupStateful({
      filters: makeFilters({ statuses: new Set(['new']) }),
    });
    fireEvent.click(screen.getByText(/Clear \(1\)/));
    expect(last().statuses.size).toBe(0);
  });

  it('toggles a status option on (line 207 onToggle)', () => {
    const { last } = setupStateful();
    fireEvent.click(screen.getByText('completed'));
    expect(last().statuses.has('completed')).toBe(true);
  });

  it('toggles a severity option on (line 215 onToggle)', () => {
    const { last } = setupStateful();
    fireEvent.click(screen.getByText('P2'));
    expect(last().severities.has('P2')).toBe(true);
  });

  it('clears the repos set via the Repos MultiSelect Clear button (line 199)', () => {
    const { last } = setupStateful({
      filters: makeFilters({ repos: new Set(['repo-a', 'repo-b']) }),
      repoOptions: ['repo-a', 'repo-b'],
    });
    // The Repos popover Clear button reads "Clear (2)". Status/Severity have none,
    // so this is unambiguous.
    fireEvent.click(screen.getByText(/Clear \(2\)/));
    expect(last().repos.size).toBe(0);
  });

  it('removes a status chip via toggleSet (line 159)', () => {
    const { last } = setupStateful({
      filters: makeFilters({ statuses: new Set(['new']) }),
    });
    // The chips row contains a "new" status chip. The option list also has "new",
    // so pick the chip in the chips row (last match: chips render after options).
    const matches = screen.getAllByRole('button', { name: /new/ });
    fireEvent.click(matches[matches.length - 1]);
    expect(last().statuses.has('new')).toBe(false);
  });

  it('removes a severity chip via toggleSet (line 164)', () => {
    const { last } = setupStateful({
      filters: makeFilters({ severities: new Set(['P1']) }),
    });
    const matches = screen.getAllByRole('button', { name: /P1/ });
    fireEvent.click(matches[matches.length - 1]);
    expect(last().severities.has('P1')).toBe(false);
  });

  it('clears the severity set via the Severity MultiSelect Clear button (line 216)', () => {
    const { last } = setupStateful({
      filters: makeFilters({ severities: new Set(['P0', 'P1']) }),
    });
    // Only severities have selections -> "Clear (2)" is unambiguous.
    fireEvent.click(screen.getByText(/Clear \(2\)/));
    expect(last().severities.size).toBe(0);
  });

  it('exercises the popover onOpenChange handler (open then close resets query)', () => {
    setupStateful({ repoOptions: ['frontend'] });
    // Type into the searchable Repos input.
    const searchInput = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(searchInput, { target: { value: 'front' } });
    expect(searchInput.value).toBe('front');
    // Open then close the Repos popover -> onOpenChange(false) clears the query.
    const opens = screen.getAllByTestId('popover-open');
    const closes = screen.getAllByTestId('popover-close');
    fireEvent.click(opens[0]);
    fireEvent.click(closes[0]);
    expect(screen.getByPlaceholderText(/Search repos/i).value).toBe('');
  });
});
