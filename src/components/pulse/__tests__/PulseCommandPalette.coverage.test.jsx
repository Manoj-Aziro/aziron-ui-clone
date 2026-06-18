import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseCommandPalette from '../PulseCommandPalette';

// Lucide icons -> tiny stubs keyed by name so we don't depend on real SVGs.
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <svg data-icon={name} {...props} />;
  return {
    Activity: make('Activity'),
    GitBranch: make('GitBranch'),
    GitPullRequest: make('GitPullRequest'),
    Play: make('Play'),
    // Used transitively by ui/dialog (X) and atoms (Loader2, ChevronRight) and ui/input (Calendar).
    X: make('X'),
    Loader2: make('Loader2'),
    ChevronRight: make('ChevronRight'),
    Calendar: make('Calendar'),
  };
});

const connections = [
  { repo_full_name: 'octo/repo-a' },
  { repo_full_name: 'octo/repo-b' },
  { repo_full_name: 'octo/repo-a' }, // duplicate, deduped via Set
  { repo_full_name: null }, // filtered out by Boolean
];

const inbox = [
  { id: 'i1', title: 'Fix login bug', repo_full_name: 'octo/repo-a' },
  { id: 'i2', title: 'Add dark mode', repo_full_name: 'octo/repo-b' },
];

const sessions = [
  { id: 's1', title: 'Refactor auth', session_type: 'agent', status: 'running' },
  { id: 's2', title: 'Generate docs', session_type: 'tool', status: undefined },
];

function setup(overrides = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    inbox,
    sessions,
    connections,
    onOpenItem: vi.fn(),
    onOpenSession: vi.fn(),
    onFilterRepo: vi.fn(),
    ...overrides,
  };
  const utils = render(<PulseCommandPalette {...props} />);
  return { props, ...utils };
}

const getInput = () => screen.getByPlaceholderText('Search repos, PRs, issues, sessions…');

// The repo result renders its name in the leading <span class="truncate"> label,
// while inbox items render their repo_full_name in the trailing "sub" span. To click
// the repo entry unambiguously, find the button whose label span equals the repo name.
const getResultButton = (label) =>
  screen
    .getAllByRole('button')
    .find((btn) => btn.querySelector('span.truncate')?.textContent === label);

describe('PulseCommandPalette', () => {
  it('does not render content when closed', () => {
    setup({ open: false });
    expect(screen.queryByPlaceholderText('Search repos, PRs, issues, sessions…')).toBeNull();
  });

  it('renders repos, items, and sessions when open with no query', () => {
    setup();
    // Repos (deduped + non-null only) — each repo name also appears as an item sub,
    // so target the repo result button by its leading label span.
    expect(getResultButton('octo/repo-a')).toBeTruthy();
    expect(getResultButton('octo/repo-b')).toBeTruthy();
    // Inbox items
    expect(screen.getByText('Fix login bug')).toBeInTheDocument();
    expect(screen.getByText('Add dark mode')).toBeInTheDocument();
    // Sessions
    expect(screen.getByText('Refactor auth')).toBeInTheDocument();
    expect(screen.getByText('Generate docs')).toBeInTheDocument();
    // StatusPill rendered for session with a status
    expect(screen.getByText('running')).toBeInTheDocument();
  });

  it('shows "No matches" when nothing matches the query', () => {
    setup();
    fireEvent.change(getInput(), { target: { value: 'zzz-nothing-here' } });
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('filters results by query across repos, items, and sessions', () => {
    setup();
    fireEvent.change(getInput(), { target: { value: 'repo-a' } });
    // repo-a matches the repo entry and the inbox item with repo_full_name repo-a
    expect(getResultButton('octo/repo-a')).toBeTruthy();
    expect(screen.getByText('Fix login bug')).toBeInTheDocument();
    // repo-b entry should be gone
    expect(screen.queryByText('octo/repo-b')).toBeNull();
    expect(screen.queryByText('Add dark mode')).toBeNull();
    // sessions don't match "repo-a"
    expect(screen.queryByText('Refactor auth')).toBeNull();
  });

  it('matches sessions by session_type', () => {
    setup();
    fireEvent.change(getInput(), { target: { value: 'agent' } });
    expect(screen.getByText('Refactor auth')).toBeInTheDocument();
    expect(screen.queryByText('Generate docs')).toBeNull();
  });

  it('runs the repo action on click and closes the palette', () => {
    const { props } = setup();
    fireEvent.click(getResultButton('octo/repo-a'));
    expect(props.onFilterRepo).toHaveBeenCalledWith('octo/repo-a');
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('runs the item action on click', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Fix login bug'));
    expect(props.onOpenItem).toHaveBeenCalledWith(inbox[0]);
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('runs the session action on click', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Refactor auth'));
    expect(props.onOpenSession).toHaveBeenCalledWith(sessions[0]);
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('updates active index on mouse enter', () => {
    setup();
    const itemBtn = screen.getByText('Fix login bug').closest('button');
    fireEvent.mouseEnter(itemBtn);
    expect(itemBtn.className).toContain('bg-muted');
  });

  it('navigates with ArrowDown/ArrowUp and runs the active result with Enter', () => {
    const { props } = setup();
    const input = getInput();
    // First result is the first repo (octo/repo-a). Move down twice -> third result.
    // Order: repo-a, repo-b, item i1, item i2, session s1, session s2
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // active=1 (repo-b)
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // active=2 (item i1)
    fireEvent.keyDown(input, { key: 'ArrowUp' }); // active=1 (repo-b)
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onFilterRepo).toHaveBeenCalledWith('octo/repo-b');
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('Enter on the default active (index 0) runs the first result', () => {
    const { props } = setup();
    fireEvent.keyDown(getInput(), { key: 'Enter' });
    expect(props.onFilterRepo).toHaveBeenCalledWith('octo/repo-a');
  });

  it('ArrowUp does not go below index 0', () => {
    const { props } = setup();
    const input = getInput();
    fireEvent.keyDown(input, { key: 'ArrowUp' }); // clamp at 0
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onFilterRepo).toHaveBeenCalledWith('octo/repo-a');
  });

  it('ArrowDown does not exceed the last result index', () => {
    const { props } = setup();
    const input = getInput();
    // Spam ArrowDown well past the number of results (6 results -> max index 5)
    for (let i = 0; i < 20; i += 1) {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
    }
    fireEvent.keyDown(input, { key: 'Enter' });
    // Last result is the final session (s2)
    expect(props.onOpenSession).toHaveBeenCalledWith(sessions[1]);
  });

  it('Enter is a no-op when there are no results', () => {
    const { props } = setup();
    const input = getInput();
    fireEvent.change(input, { target: { value: 'zzz-nothing-here' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onFilterRepo).not.toHaveBeenCalled();
    expect(props.onOpenItem).not.toHaveBeenCalled();
    expect(props.onOpenSession).not.toHaveBeenCalled();
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it('resets active index to 0 when the query changes', () => {
    const { props } = setup();
    const input = getInput();
    // Move active down, then change query (resets active to 0)
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.change(input, { target: { value: 'octo' } });
    // After reset, Enter should run the first matching repo result
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onFilterRepo).toHaveBeenCalledWith('octo/repo-a');
  });

  it('uses default empty arrays when collections are omitted', () => {
    render(<PulseCommandPalette open onOpenChange={vi.fn()} />);
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });
});
