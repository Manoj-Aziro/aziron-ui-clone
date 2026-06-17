import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VersionHistoryPanel } from '../VersionHistoryPanel';

vi.mock('lucide-react', () => ({ History: () => <span data-testid="history-icon" /> }));
vi.mock('@/components/ui/popover', () => ({
  PopoverContent: ({ children }) => <div data-testid="popover">{children}</div>,
}));

describe('VersionHistoryPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows empty message when no versions', () => {
    render(<VersionHistoryPanel versionHistory={[]} />);
    expect(screen.getByText(/No saved revisions yet/)).toBeInTheDocument();
  });

  it('renders versions with savedAt timestamp and stepCount', () => {
    const versions = [
      { id: '1', label: 'v1', savedAt: '2024-01-01T10:00:00Z', stepCount: 3 },
    ];
    render(<VersionHistoryPanel versionHistory={versions} />);
    expect(screen.getByText('v1')).toBeInTheDocument();
    expect(screen.getByText(/· 3 steps/)).toBeInTheDocument();
  });

  it('renders version with date fallback and no stepCount', () => {
    const versions = [{ id: '2', label: 'v2', date: 'yesterday' }];
    render(<VersionHistoryPanel versionHistory={versions} />);
    expect(screen.getByText('yesterday')).toBeInTheDocument();
  });

  it('renders em-dash when no savedAt or date', () => {
    render(<VersionHistoryPanel versionHistory={[{ id: '3', label: 'v3' }]} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('restore button calls onRestoreVersion and onClose', () => {
    const onRestoreVersion = vi.fn();
    const onClose = vi.fn();
    const version = { id: '4', label: 'v4', date: 'now' };
    render(
      <VersionHistoryPanel
        versionHistory={[version]}
        onRestoreVersion={onRestoreVersion}
        onClose={onClose}
      />
    );
    fireEvent.click(screen.getByText('Restore'));
    expect(onRestoreVersion).toHaveBeenCalledWith(version);
    expect(onClose).toHaveBeenCalled();
  });

  it('tolerates missing callbacks on restore', () => {
    render(<VersionHistoryPanel versionHistory={[{ id: '5', label: 'v5', date: 'x' }]} />);
    expect(() => fireEvent.click(screen.getByText('Restore'))).not.toThrow();
  });

  it('uses default empty array when versionHistory not provided', () => {
    render(<VersionHistoryPanel />);
    expect(screen.getByText(/No saved revisions yet/)).toBeInTheDocument();
  });
});
