import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseFilterBar from '../PulseFilterBar';
import { emptyFilters } from '@/lib/pulse/filters';

vi.mock('@/components/ui/popover', () => ({
  // expose onOpenChange via a hidden control so we can drive the open/close branch
  Popover: ({ children, onOpenChange }) => (
    <div>
      <button data-testid="popover-close" onClick={() => onOpenChange?.(false)} />
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

// Drive type-tab switching through the real onValueChange callback.
vi.mock('@/components/ui/tabs', () => {
  const ctx = { onValueChange: null };
  return {
    Tabs: ({ children, onValueChange }) => {
      ctx.onValueChange = onValueChange;
      return <div>{children}</div>;
    },
    TabsList: ({ children }) => <div>{children}</div>,
    TabsTrigger: ({ children, value }) => (
      <button data-value={value} onClick={() => ctx.onValueChange?.(value)}>
        {children}
      </button>
    ),
  };
});

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

const REPO_OPTIONS = ['org/repo-a', 'org/repo-b'];

function makeFilters(overrides = {}) {
  return { ...emptyFilters(), ...overrides };
}

function setup(overrides = {}) {
  const setFilters = vi.fn();
  const onViewChange = vi.fn();
  const props = {
    filters: makeFilters(),
    setFilters,
    repoOptions: REPO_OPTIONS,
    view: 'board',
    onViewChange,
    shown: 5,
    total: 10,
    ...overrides,
  };
  const utils = render(<PulseFilterBar {...props} />);
  return { ...utils, setFilters, onViewChange, props };
}

describe('PulseFilterBar', () => {
  it('renders type tabs, multiselects, search, and counts', () => {
    const { container } = setup();
    // label appears on both the popover trigger and the popover header
    expect(screen.getAllByText('Repos').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Status').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Severity').length).toBeGreaterThan(0);
    // count strip shows "5", " / 10", and " items" as adjacent nodes
    expect(container.textContent).toContain('/ 10');
    expect(container.textContent).toContain('items');
  });

  it('does not show the total when it equals shown', () => {
    const { container } = setup({ total: 5, shown: 5 });
    expect(container.textContent).not.toContain('/ 5');
  });

  it('updates the search query', () => {
    const { setFilters } = setup();
    fireEvent.change(screen.getByPlaceholderText(/Search title/i), {
      target: { value: 'auth' },
    });
    expect(setFilters).toHaveBeenCalledTimes(1);
    // the onChange handler runs and produces a fresh filters object preserving the rest
    const updater = setFilters.mock.calls.at(-1)[0];
    const next = updater(makeFilters({ type: 'issue' }));
    expect(next).toHaveProperty('q');
    expect(next.type).toBe('issue');
  });

  it('switches the board/list view', () => {
    const { onViewChange } = setup({ view: 'list' });
    fireEvent.click(screen.getByText('Board'));
    expect(onViewChange).toHaveBeenCalledWith('board');
    fireEvent.click(screen.getByText('List'));
    expect(onViewChange).toHaveBeenCalledWith('list');
  });

  it('toggles a repo option (add then remove) via the multiselect', () => {
    const { setFilters } = setup();
    // option labels appear inside popover content
    fireEvent.click(screen.getByText('org/repo-a'));
    const updater = setFilters.mock.calls[0][0];
    const added = updater(makeFilters());
    expect(added.repos.has('org/repo-a')).toBe(true);
    // removing again
    const removed = updater(makeFilters({ repos: new Set(['org/repo-a']) }));
    expect(removed.repos.has('org/repo-a')).toBe(false);
  });

  it('filters multiselect options by the in-popover search box', () => {
    setup();
    const searchBox = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(searchBox, { target: { value: 'repo-b' } });
    expect(screen.getByText('org/repo-b')).toBeInTheDocument();
    expect(screen.queryByText('org/repo-a')).not.toBeInTheDocument();
    // no matches branch
    fireEvent.change(searchBox, { target: { value: 'zzz' } });
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('shows "No options" when a multiselect has none', () => {
    setup({ repoOptions: [] });
    expect(screen.getAllByText('No options').length).toBeGreaterThan(0);
  });

  it('renders active filter chips and removes them', () => {
    const { setFilters } = setup({
      filters: makeFilters({
        type: 'pull_request',
        repos: new Set(['org/repo-a']),
        statuses: new Set(['new']),
        severities: new Set(['P0']),
        q: 'auth',
      }),
    });
    // the search chip uses curly quotes
    expect(screen.getByText('“auth”')).toBeInTheDocument();

    // clear all resets via emptyFilters()
    fireEvent.click(screen.getByText('Clear all'));
    expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ type: 'all' }));
  });

  it('clears an individual multiselect via the Clear button', () => {
    const { setFilters } = setup({
      filters: makeFilters({ statuses: new Set(['new', 'failed']) }),
    });
    // Clear (2) appears in the status popover header
    fireEvent.click(screen.getByText(/Clear \(2\)/));
    const updater = setFilters.mock.calls[0][0];
    expect(updater(makeFilters()).statuses.size).toBe(0);
  });

  it('removes a type chip back to "all"', () => {
    const { setFilters } = setup({ filters: makeFilters({ type: 'issue' }) });
    // "Issues" appears in the tab trigger and the active chip; the chip is rendered last
    const matches = screen.getAllByText('Issues');
    fireEvent.click(matches[matches.length - 1]);
    const updater = setFilters.mock.calls.at(-1)[0];
    expect(updater(makeFilters({ type: 'issue' }))).toMatchObject({ type: 'all' });
  });

  it('changes the item type via the tabs', () => {
    const { setFilters } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'PRs' }));
    const updater = setFilters.mock.calls.at(-1)[0];
    expect(updater(makeFilters())).toMatchObject({ type: 'pull_request' });
  });

  it('toggles status and severity options', () => {
    const { setFilters } = setup();
    fireEvent.click(screen.getByText('new'));
    let updater = setFilters.mock.calls.at(-1)[0];
    expect(updater(makeFilters()).statuses.has('new')).toBe(true);

    fireEvent.click(screen.getByText('P0'));
    updater = setFilters.mock.calls.at(-1)[0];
    expect(updater(makeFilters()).severities.has('P0')).toBe(true);
  });

  it('clears repos, statuses, and severities via their Clear buttons', () => {
    const { setFilters } = setup({
      filters: makeFilters({
        repos: new Set(['org/repo-a']),
        statuses: new Set(['new']),
        severities: new Set(['P0']),
      }),
    });
    // each multiselect popover header shows a Clear (n) button
    screen.getAllByText(/Clear \(1\)/).forEach((btn) => fireEvent.click(btn));
    expect(setFilters).toHaveBeenCalled();
    // each clear updater empties its own set
    const repoUpdater = setFilters.mock.calls[0][0];
    expect(repoUpdater(makeFilters()).repos.size).toBe(0);
  });

  it('removes repo, status, and severity chips individually', () => {
    const { setFilters } = setup({
      filters: makeFilters({
        repos: new Set(['org/repo-a']),
        statuses: new Set(['new']),
        severities: new Set(['P0']),
      }),
    });
    // chips render after the controls; click each chip (repo/status/severity)
    // repo chip text
    const repoChips = screen.getAllByText('org/repo-a');
    fireEvent.click(repoChips[repoChips.length - 1]);
    const statusChips = screen.getAllByText('new');
    fireEvent.click(statusChips[statusChips.length - 1]);
    const sevChips = screen.getAllByText('P0');
    fireEvent.click(sevChips[sevChips.length - 1]);

    // each removal produces a toggle updater that drops its value
    const repoUpdater = setFilters.mock.calls[0][0];
    expect(repoUpdater(makeFilters({ repos: new Set(['org/repo-a']) })).repos.size).toBe(0);
    const statusUpdater = setFilters.mock.calls[1][0];
    expect(statusUpdater(makeFilters({ statuses: new Set(['new']) })).statuses.size).toBe(0);
    const sevUpdater = setFilters.mock.calls[2][0];
    expect(sevUpdater(makeFilters({ severities: new Set(['P0']) })).severities.size).toBe(0);
  });

  it('removes the search-query chip', () => {
    const { setFilters } = setup({ filters: makeFilters({ q: 'auth' }) });
    fireEvent.click(screen.getByText('“auth”'));
    const updater = setFilters.mock.calls.at(-1)[0];
    expect(updater(makeFilters({ q: 'auth' }))).toMatchObject({ q: '' });
  });

  it('resets the in-popover search query when the popover closes', () => {
    setup();
    const searchBox = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(searchBox, { target: { value: 'repo-b' } });
    expect(searchBox).toHaveValue('repo-b');
    // closing the popover clears the local query
    fireEvent.click(screen.getAllByTestId('popover-close')[0]);
    expect(screen.getByPlaceholderText(/Search repos/i)).toHaveValue('');
  });
});
