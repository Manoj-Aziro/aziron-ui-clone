import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseFilterBar from '../PulseFilterBar';
import { emptyFilters } from '@/lib/pulse/filters';

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, onOpenChange }) => (
    <div>
      <button type="button" data-testid="popover-close" onClick={() => onOpenChange?.(false)} />
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('@/components/ui/tabs', () => {
  const ctx = { onValueChange: null };
  return {
    Tabs: ({ children, onValueChange }) => {
      ctx.onValueChange = onValueChange;
      return <div>{children}</div>;
    },
    TabsList: ({ children }) => <div>{children}</div>,
    TabsTrigger: ({ children, value }) => (
      <button type="button" data-value={value} onClick={() => ctx.onValueChange?.(value)}>
        {children}
      </button>
    ),
  };
});

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

const REPO_OPTIONS = ['org/repo-a', 'org/repo-b'];
const FULL_REPO_OPTIONS = [
  { value: 'MsysTechnologiesllc/Aziron', label: 'MsysTechnologiesllc/Aziron' },
  { value: 'MsysTechnologiesllc/aziron-ui', label: 'MsysTechnologiesllc/aziron-ui' },
  { value: 'MsysTechnologiesllc/frr', label: 'MsysTechnologiesllc/frr' },
];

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

function FilterHarness() {
  const [filters, setFilters] = useState(() => emptyFilters());
  return (
    <PulseFilterBar
      filters={filters}
      setFilters={setFilters}
      repoOptions={FULL_REPO_OPTIONS}
      view="board"
      onViewChange={vi.fn()}
      shown={200}
      total={200}
    />
  );
}

describe('PulseFilterBar', () => {
  it('renders type tabs, multiselects, search, and counts', () => {
    const { container } = setup();
    expect(screen.getAllByText('Repos').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Status').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Severity').length).toBeGreaterThan(0);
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

  it('shows all repo checkboxes as selected when the empty repo filter means all repos', () => {
    render(<FilterHarness />);

    expect(screen.getByText('All 3 repos included')).toBeInTheDocument();
    FULL_REPO_OPTIONS.forEach((repo) => {
      expect(screen.getByRole('button', { name: repo.label })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'MsysTechnologiesllc/frr' }));

    expect(screen.getByText('2 of 3 repos selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MsysTechnologiesllc/frr' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('can uncheck and reselect all repositories', () => {
    render(<FilterHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'All repositories' }));

    expect(screen.getByText('No repos selected')).toBeInTheDocument();
    FULL_REPO_OPTIONS.forEach((repo) => {
      expect(screen.getByRole('button', { name: repo.label })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'All repositories' }));
    expect(screen.getByText('All 3 repos included')).toBeInTheDocument();
  });

  it('deselects from the all-repos shorthand and normalizes a full selection back to all', () => {
    const { setFilters } = setup();
    fireEvent.click(screen.getByText('org/repo-a'));

    const updater = setFilters.mock.calls[0][0];
    const deselected = updater(makeFilters());
    expect([...deselected.repos]).toEqual(['org/repo-b']);

    const allSelected = updater(makeFilters({ repos: new Set(['org/repo-b']) }));
    expect(allSelected.repos.size).toBe(0);
  });

  it('keeps a true none state when the last selected repository is unchecked', () => {
    const { setFilters } = setup({
      filters: makeFilters({ repos: new Set(['org/repo-a']) }),
    });
    fireEvent.click(screen.getAllByText('org/repo-a')[0]);

    const updater = setFilters.mock.calls[0][0];
    const next = updater(makeFilters({ repos: new Set(['org/repo-a']) }));
    expect(next.repos.size).toBe(1);
    expect([...next.repos][0]).toContain('no_repos_selected');
  });

  it('filters multiselect options by the in-popover search box', () => {
    setup();
    const searchBox = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(searchBox, { target: { value: 'repo-b' } });
    expect(screen.getByText('org/repo-b')).toBeInTheDocument();
    expect(screen.queryByText('org/repo-a')).not.toBeInTheDocument();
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
    expect(screen.getByText('“auth”')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Clear all'));
    expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ type: 'all' }));
  });

  it('clears an individual multiselect via the Clear button', () => {
    const { setFilters } = setup({
      filters: makeFilters({ statuses: new Set(['new', 'failed']) }),
    });
    fireEvent.click(screen.getByText(/Clear \(2\)/));
    const updater = setFilters.mock.calls[0][0];
    expect(updater(makeFilters()).statuses.size).toBe(0);
  });

  it('removes a type chip back to "all"', () => {
    const { setFilters } = setup({ filters: makeFilters({ type: 'issue' }) });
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
    screen.getAllByText(/Clear \(1\)/).forEach((btn) => fireEvent.click(btn));
    expect(setFilters).toHaveBeenCalled();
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
    const repoChips = screen.getAllByText('org/repo-a');
    fireEvent.click(repoChips[repoChips.length - 1]);
    const statusChips = screen.getAllByText('new');
    fireEvent.click(statusChips[statusChips.length - 1]);
    const sevChips = screen.getAllByText('P0');
    fireEvent.click(sevChips[sevChips.length - 1]);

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
    fireEvent.click(screen.getAllByTestId('popover-close')[0]);
    expect(screen.getByPlaceholderText(/Search repos/i)).toHaveValue('');
  });
});
