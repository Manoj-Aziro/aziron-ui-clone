import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ActivityLogsTab } from '../ActivityLogsTab';

// Capture the options passed to useVirtualizer so we can exercise the
// getScrollElement / estimateSize callbacks (source lines 46-47), which the
// existing dialogs-tabs.test.jsx mock never invokes.
const mocks = vi.hoisted(() => ({
  virtualizerOptions: null,
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options) => {
    mocks.virtualizerOptions = options;
    return {
      getTotalSize: () => options.count * 53,
      getVirtualItems: () =>
        Array.from({ length: options.count }, (_, index) => ({
          index,
          start: index * 53,
        })),
    };
  },
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

const baseLogs = [
  { id: 1, dateTime: '2026-01-02T00:00:00Z', action: 'Updated', performedBy: 'Charlie' },
  { id: 2, dateTime: '2026-01-01T00:00:00Z', action: 'Created', performedBy: 'Ada' },
  { id: 3, dateTime: '2026-01-03T00:00:00Z', action: 'Deleted', performedBy: 'Bob' },
];

function renderTab(overrides = {}) {
  const props = {
    activityLogs: baseLogs,
    activitySearch: '',
    setActivitySearch: vi.fn(),
    activitySortConfig: { key: 'dateTime', direction: 'asc' },
    handleActivitySort: vi.fn(),
    formatDateTime: (d) => `FMT:${d}`,
    apiKeyName: 'k1',
    ...overrides,
  };
  const utils = render(<ActivityLogsTab {...props} />);
  return { ...utils, props };
}

describe('ActivityLogsTab coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.virtualizerOptions = null;
  });

  it('sorts by dateTime ascending and renders formatted rows', () => {
    renderTab({ activitySortConfig: { key: 'dateTime', direction: 'asc' } });

    const cells = screen.getAllByText(/^FMT:/);
    // ascending => oldest (2026-01-01) first, newest (2026-01-03) last
    expect(cells[0]).toHaveTextContent('FMT:2026-01-01T00:00:00Z');
    expect(cells[cells.length - 1]).toHaveTextContent('FMT:2026-01-03T00:00:00Z');
  });

  it('sorts by dateTime descending (direction !== asc branch)', () => {
    renderTab({ activitySortConfig: { key: 'dateTime', direction: 'desc' } });

    const cells = screen.getAllByText(/^FMT:/);
    expect(cells[0]).toHaveTextContent('FMT:2026-01-03T00:00:00Z');
    expect(cells[cells.length - 1]).toHaveTextContent('FMT:2026-01-01T00:00:00Z');
  });

  it('sorts by a non-dateTime key using localeCompare (line 38)', () => {
    renderTab({ activitySortConfig: { key: 'performedBy', direction: 'asc' } });

    const names = ['Ada', 'Bob', 'Charlie'];
    names.forEach((n) => expect(screen.getByText(n)).toBeInTheDocument());

    // verify ordering: Ada < Bob < Charlie ascending
    const rows = screen.getAllByRole('row');
    const bodyRowText = rows
      .map((r) => r.textContent)
      .filter((t) => t.includes('Ada') || t.includes('Bob') || t.includes('Charlie'));
    expect(bodyRowText[0]).toContain('Ada');
    expect(bodyRowText[1]).toContain('Bob');
    expect(bodyRowText[2]).toContain('Charlie');
  });

  it('sorts by non-dateTime key descending via localeCompare', () => {
    renderTab({ activitySortConfig: { key: 'action', direction: 'desc' } });

    const rows = screen.getAllByRole('row');
    const bodyRowText = rows
      .map((r) => r.textContent)
      .filter((t) => t.includes('Updated') || t.includes('Created') || t.includes('Deleted'));
    // desc: Updated, Deleted, Created
    expect(bodyRowText[0]).toContain('Updated');
    expect(bodyRowText[1]).toContain('Deleted');
    expect(bodyRowText[2]).toContain('Created');
  });

  it('invokes handleActivitySort with dateTime when header button clicked (line 116)', () => {
    const handleActivitySort = vi.fn();
    renderTab({ handleActivitySort });

    fireEvent.click(screen.getByRole('button', { name: /Date & Time/i }));
    expect(handleActivitySort).toHaveBeenCalledWith('dateTime');
  });

  it('invokes handleActivitySort with action when Performed By button clicked (line 135)', () => {
    const handleActivitySort = vi.fn();
    renderTab({ handleActivitySort });

    fireEvent.click(screen.getByRole('button', { name: /Performed By/i }));
    expect(handleActivitySort).toHaveBeenCalledWith('action');
  });

  it('filters logs by search term (case-insensitive)', () => {
    renderTab({ activitySearch: 'AD' });

    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
    expect(screen.queryByText('Charlie')).not.toBeInTheDocument();
  });

  it('shows empty state when no logs match', () => {
    renderTab({ activityLogs: [] });
    expect(screen.getByText('No activity logs found')).toBeInTheDocument();
  });

  it('shows empty state when search matches nothing', () => {
    renderTab({ activitySearch: 'zzz-nobody' });
    expect(screen.getByText('No activity logs found')).toBeInTheDocument();
  });

  it('calls setActivitySearch on search input change', () => {
    const setActivitySearch = vi.fn();
    renderTab({ setActivitySearch });

    fireEvent.change(screen.getByPlaceholderText('Search by user...'), {
      target: { value: 'bob' },
    });
    expect(setActivitySearch).toHaveBeenCalledWith('bob');
  });

  it('exercises virtualizer getScrollElement and estimateSize callbacks (lines 46-47)', () => {
    renderTab();
    const opts = mocks.virtualizerOptions;
    expect(opts).toBeTruthy();
    expect(opts.count).toBe(baseLogs.length);
    // getScrollElement reads activityTableRef.current (the scroll container)
    expect(opts.getScrollElement()).toBeInstanceOf(HTMLElement);
    expect(opts.estimateSize()).toBe(53);
    expect(opts.overscan).toBe(5);
  });
});
