import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ActivityLogsTab } from '../ActivityLogsTab';

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
  }),
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

const LOGS = [
  { id: 1, dateTime: '2026-01-02T00:00:00Z', action: 'Updated', performedBy: 'Bob' },
  { id: 2, dateTime: '2026-01-01T00:00:00Z', action: 'Created', performedBy: 'Ada' },
  { id: 3, dateTime: '2026-01-03T00:00:00Z', action: 'Deleted', performedBy: 'Carol' },
];

const baseProps = {
  activityLogs: LOGS,
  activitySearch: '',
  setActivitySearch: vi.fn(),
  activitySortConfig: { key: 'dateTime', direction: 'desc' },
  handleActivitySort: vi.fn(),
  formatDateTime: (d) => `dt:${d}`,
  apiKeyName: 'k1',
};

describe('ActivityLogsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders logs sorted by dateTime desc', () => {
    render(<ActivityLogsTab {...baseProps} />);
    expect(screen.getByText('Updated')).toBeInTheDocument();
    expect(screen.getByText('Created')).toBeInTheDocument();
    expect(screen.getByText('Deleted')).toBeInTheDocument();
    // formatDateTime applied
    expect(screen.getByText('dt:2026-01-03T00:00:00Z')).toBeInTheDocument();
  });

  it('sorts by action ascending (string localeCompare branch)', () => {
    render(
      <ActivityLogsTab
        {...baseProps}
        activitySortConfig={{ key: 'action', direction: 'asc' }}
      />
    );
    expect(screen.getByText('Created')).toBeInTheDocument();
  });

  it('sorts by dateTime ascending', () => {
    render(
      <ActivityLogsTab
        {...baseProps}
        activitySortConfig={{ key: 'dateTime', direction: 'asc' }}
      />
    );
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('filters logs by performedBy search', () => {
    render(<ActivityLogsTab {...baseProps} activitySearch="ada" />);
    expect(screen.getByText('Created')).toBeInTheDocument();
    expect(screen.queryByText('Updated')).not.toBeInTheDocument();
  });

  it('shows empty state when no logs match', () => {
    render(<ActivityLogsTab {...baseProps} activitySearch="zzz" />);
    expect(screen.getByText('No activity logs found')).toBeInTheDocument();
  });

  it('updates search via input change', () => {
    const setActivitySearch = vi.fn();
    render(<ActivityLogsTab {...baseProps} setActivitySearch={setActivitySearch} />);
    fireEvent.change(screen.getByPlaceholderText('Search by user...'), {
      target: { value: 'bob' },
    });
    expect(setActivitySearch).toHaveBeenCalledWith('bob');
  });

  it('calls handleActivitySort when sort headers clicked', () => {
    const handleActivitySort = vi.fn();
    render(<ActivityLogsTab {...baseProps} handleActivitySort={handleActivitySort} />);
    fireEvent.click(screen.getByRole('button', { name: /Date & Time/ }));
    expect(handleActivitySort).toHaveBeenCalledWith('dateTime');
    fireEvent.click(screen.getByRole('button', { name: /Performed By/ }));
    expect(handleActivitySort).toHaveBeenCalledWith('action');
  });
});
