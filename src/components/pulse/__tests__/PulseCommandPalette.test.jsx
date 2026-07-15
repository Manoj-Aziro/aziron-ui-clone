import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseCommandPalette from '../PulseCommandPalette';

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }) => <div data-testid="dialog">{children}</div>,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

const CONNECTIONS = [
  { repo_full_name: 'org/repo-a' },
  { repo_full_name: 'org/repo-b' },
  { repo_full_name: 'org/repo-a' }, // dup → deduped
  { repo_full_name: null },
];

const INBOX = [
  { id: 'i1', title: 'Fix login', repo_full_name: 'org/repo-a', external_id: '861' },
  { id: 'i2', title: 'Add tests', repo_full_name: 'org/repo-b' },
];

const SESSIONS = [
  {
    id: 's1',
    title: 'Review session',
    session_type: 'pr_review',
    status: 'running',
    repo_full_name: 'org/repo-a',
    pr_number: 861,
  },
];

function setup(overrides = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    inbox: INBOX,
    sessions: SESSIONS,
    connections: CONNECTIONS,
    onOpenItem: vi.fn(),
    onOpenSession: vi.fn(),
    onFilterRepo: vi.fn(),
    ...overrides,
  };
  render(<PulseCommandPalette {...props} />);
  return props;
}

describe('PulseCommandPalette', () => {
  it('renders deduped repos, inbox items, and sessions', () => {
    setup();
    // repo label + inbox-item sub both show 'org/repo-a'
    expect(screen.getAllByText('org/repo-a').length).toBeGreaterThan(0);
    expect(screen.getByText('Fix login')).toBeInTheDocument();
    expect(screen.getByText('Review session')).toBeInTheDocument();
  });

  it('filters results by the search query', () => {
    setup();
    const input = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(input, { target: { value: 'login' } });
    expect(screen.getByText('Fix login')).toBeInTheDocument();
    expect(screen.queryByText('Add tests')).not.toBeInTheDocument();
  });

  it('finds inbox items and sessions by PR number', () => {
    setup();
    fireEvent.change(screen.getByPlaceholderText(/Search repos/i), { target: { value: '861' } });
    expect(screen.getByText('Fix login')).toBeInTheDocument();
    expect(screen.getByText('Review session')).toBeInTheDocument();
  });

  it('forwards query changes for full-dataset server search', () => {
    const onQueryChange = vi.fn();
    setup({ onQueryChange });
    fireEvent.change(screen.getByPlaceholderText(/Search repos/i), { target: { value: '#861' } });
    expect(onQueryChange).toHaveBeenCalledWith('#861');
  });

  it('shows a searching state while remote results are loading', () => {
    setup({ inbox: [], sessions: [], connections: [], searching: true });
    expect(screen.getByText('Searching…')).toBeInTheDocument();
  });

  it('shows the no-matches empty state', () => {
    setup();
    const input = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.change(input, { target: { value: 'zzz-no-match' } });
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('runs a repo result and closes the palette', () => {
    const props = setup();
    // first match is the repo result button (label), the rest are inbox subs
    fireEvent.click(screen.getAllByText('org/repo-a')[0]);
    expect(props.onFilterRepo).toHaveBeenCalledWith('org/repo-a');
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('runs an inbox item and a session via click', () => {
    const props = setup();
    fireEvent.click(screen.getByText('Fix login'));
    expect(props.onOpenItem).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Review session'));
    expect(props.onOpenSession).toHaveBeenCalled();
  });

  it('navigates with arrow keys and selects with Enter', () => {
    const props = setup();
    const input = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('handles hover to set the active row', () => {
    setup();
    fireEvent.mouseEnter(screen.getByText('Fix login'));
    // no throw; active state updated
    expect(screen.getByText('Fix login')).toBeInTheDocument();
  });

  it('renders defaults when no data is supplied', () => {
    render(<PulseCommandPalette open onOpenChange={vi.fn()} />);
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('pressing Enter with no results does nothing', () => {
    const props = setup({ inbox: [], sessions: [], connections: [] });
    const input = screen.getByPlaceholderText(/Search repos/i);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onOpenChange).not.toHaveBeenCalled();
    expect(props.onOpenItem).not.toHaveBeenCalled();
  });

  it('ignores unrelated keys', () => {
    setup();
    const input = screen.getByPlaceholderText(/Search repos/i);
    // a key that is not Arrow/Enter takes no special branch
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.getByText('Fix login')).toBeInTheDocument();
  });

  it('renders items without a sub and sessions with a status pill', () => {
    setup({
      connections: [],
      inbox: [{ id: 'i9', title: 'No-repo item' }],
      sessions: [{ id: 's9', title: 'Queued session', session_type: '', status: 'queued' }],
    });
    expect(screen.getByText('No-repo item')).toBeInTheDocument();
    expect(screen.getByText('Queued session')).toBeInTheDocument();
    // status pill from the session
    expect(screen.getByText('queued')).toBeInTheDocument();
  });
});
