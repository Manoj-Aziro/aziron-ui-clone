import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { VersionHistoryPanel } from '../VersionHistoryPanel';

// Render PopoverContent as a plain wrapper so we don't need a Radix Popover Root/Portal context.
vi.mock('@/components/ui/popover', () => ({
  PopoverContent: ({ children, ...props }) => (
    <div data-testid="popover-content" {...props}>
      {children}
    </div>
  ),
}));

vi.mock('lucide-react', () => ({
  History: (props) => <span data-testid="history-icon" {...props} />,
}));

describe('VersionHistoryPanel', () => {
  it('renders the header and the empty state when there is no version history', () => {
    render(<VersionHistoryPanel />);

    expect(screen.getByTestId('history-icon')).toBeInTheDocument();
    expect(screen.getByText('Version history')).toBeInTheDocument();
    expect(
      screen.getByText(/No saved revisions yet\. Edit the flow and press Save/i)
    ).toBeInTheDocument();
    // No listbox should be rendered in the empty state
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('renders the empty state when versionHistory is explicitly an empty array', () => {
    render(<VersionHistoryPanel versionHistory={[]} />);
    expect(
      screen.getByText(/No saved revisions yet/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('renders a list of versions and formats savedAt with step count', () => {
    const versionHistory = [
      {
        id: 'v1',
        label: 'Initial version',
        savedAt: '2026-01-15T10:30:00.000Z',
        stepCount: 4,
      },
    ];

    render(<VersionHistoryPanel versionHistory={versionHistory} />);

    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();
    expect(screen.getByText('Initial version')).toBeInTheDocument();

    // The formatted savedAt date plus " · 4 steps" should be present.
    const expectedDate = new Date(versionHistory[0].savedAt).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    expect(
      screen.getByText(`${expectedDate} · 4 steps`)
    ).toBeInTheDocument();
  });

  it('falls back to version.date when savedAt is absent and omits step count when not a number', () => {
    const versionHistory = [
      {
        id: 'v2',
        label: 'Manual snapshot',
        date: 'Yesterday',
        // stepCount intentionally omitted -> not a number
      },
    ];

    render(<VersionHistoryPanel versionHistory={versionHistory} />);

    expect(screen.getByText('Manual snapshot')).toBeInTheDocument();
    // date fallback used, no step count suffix
    expect(screen.getByText('Yesterday')).toBeInTheDocument();
    expect(screen.queryByText(/steps/)).not.toBeInTheDocument();
  });

  it('renders the em dash fallback when neither savedAt nor date is provided', () => {
    const versionHistory = [
      {
        id: 'v3',
        label: 'No date version',
      },
    ];

    render(<VersionHistoryPanel versionHistory={versionHistory} />);

    expect(screen.getByText('No date version')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('appends step count when stepCount is a number (including zero)', () => {
    const versionHistory = [
      {
        id: 'v4',
        label: 'Zero steps version',
        date: 'Today',
        stepCount: 0,
      },
    ];

    render(<VersionHistoryPanel versionHistory={versionHistory} />);

    expect(screen.getByText('Today · 0 steps')).toBeInTheDocument();
  });

  it('calls onRestoreVersion and onClose when Restore is clicked', () => {
    const onRestoreVersion = vi.fn();
    const onClose = vi.fn();
    const version = { id: 'v5', label: 'Restorable', date: 'Now', stepCount: 2 };

    render(
      <VersionHistoryPanel
        versionHistory={[version]}
        onRestoreVersion={onRestoreVersion}
        onClose={onClose}
      />
    );

    const item = within(screen.getByRole('listbox')).getByRole('button', {
      name: 'Restore',
    });
    fireEvent.click(item);

    expect(onRestoreVersion).toHaveBeenCalledTimes(1);
    expect(onRestoreVersion).toHaveBeenCalledWith(version);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not throw when Restore is clicked without callbacks (optional chaining branch)', () => {
    const version = { id: 'v6', label: 'No callbacks', date: 'Now' };

    render(<VersionHistoryPanel versionHistory={[version]} />);

    const button = screen.getByRole('button', { name: 'Restore' });
    expect(() => fireEvent.click(button)).not.toThrow();
  });

  it('renders one entry per version in the history', () => {
    const versionHistory = [
      { id: 'a', label: 'A', date: 'd1', stepCount: 1 },
      { id: 'b', label: 'B', date: 'd2', stepCount: 2 },
      { id: 'c', label: 'C', date: 'd3' },
    ];

    render(<VersionHistoryPanel versionHistory={versionHistory} />);

    const buttons = screen.getAllByRole('button', { name: 'Restore' });
    expect(buttons).toHaveLength(3);
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });
});
