import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RunList } from '../RunList';

// Mock UI components
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (props) => <div data-testid="skeleton" {...props} />,
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  CheckCircle: (props) => <svg data-testid="check-icon" {...props} />,
  XCircle: (props) => <svg data-testid="x-icon" {...props} />,
  Clock: (props) => <svg data-testid="clock-icon" {...props} />,
  Loader2: (props) => <svg data-testid="loader-icon" {...props} />,
}));

const defaultProps = {
  runs: [],
  loading: false,
  selectedRunName: null,
  onSelect: vi.fn(),
};

const mockRuns = [
  {
    id: 'run-123456',
    run_name: 'test_run_2026-05-07T10-07-34',
    status: 'success',
    duration_seconds: 5.25,
    started_at: '2026-05-07T10:07:34Z',
  },
  {
    id: 'run-789012',
    run_name: 'test_run_2026-05-06T15-30-00',
    status: 'error',
    duration_seconds: 120.5,
    created_at: '2026-05-06T15:30:00Z',
  },
  {
    id: 'run-345678',
    run_name: 'test_run_2026-05-05T08-00-00',
    status: 'running',
    duration_seconds: null,
    started_at: '2026-05-05T08:00:00Z',
  },
  {
    id: 'run-901234',
    run_name: 'test_run_2026-05-04T12-15-30',
    status: 'timeout',
    duration_seconds: 0.5,
  },
];

describe('RunList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders the header with title', () => {
      render(<RunList {...defaultProps} />);
      expect(screen.getByText('Run History')).toBeInTheDocument();
    });

    it('displays loading skeletons when loading', () => {
      render(<RunList {...defaultProps} loading={true} />);
      const skeletons = screen.getAllByTestId('skeleton');
      expect(skeletons).toHaveLength(3);
    });

    it('displays empty state when no runs', () => {
      render(<RunList {...defaultProps} />);
      expect(screen.getByText('No runs yet.')).toBeInTheDocument();
    });

    it('displays list of runs when provided', () => {
      render(<RunList {...defaultProps} runs={mockRuns} />);
      const listItems = screen.getAllByRole('listitem');
      expect(listItems).toHaveLength(4);
    });
  });

  describe('Status Icons', () => {
    it('renders success icon for successful runs', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[0]]} />);
      expect(screen.getByTestId('check-icon')).toBeInTheDocument();
    });

    it('renders error icon for failed runs', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[1]]} />);
      expect(screen.getByTestId('x-icon')).toBeInTheDocument();
    });

    it('renders loader icon for running runs', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[2]]} />);
      expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
    });

    it('renders clock icon for timeout runs', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[3]]} />);
      expect(screen.getByTestId('clock-icon')).toBeInTheDocument();
    });

    it('renders error icon for unknown status', () => {
      const unknownRun = { ...mockRuns[0], status: 'unknown' };
      render(<RunList {...defaultProps} runs={[unknownRun]} />);
      expect(screen.getByTestId('x-icon')).toBeInTheDocument();
    });
  });

  describe('Duration Formatting', () => {
    it('formats milliseconds correctly', () => {
      const run = { ...mockRuns[0], duration_seconds: 0.5 };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('500ms')).toBeInTheDocument();
    });

    it('formats seconds correctly', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[0]]} />);
      expect(screen.getByText('5.25s')).toBeInTheDocument();
    });

    it('formats minutes and seconds correctly', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[1]]} />);
      expect(screen.getByText('2m 1s')).toBeInTheDocument();
    });

    it('does not show duration when null', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[2]]} />);
      const listItems = screen.getAllByRole('listitem');
      // Duration should not be rendered when null
      expect(listItems[0].textContent).not.toMatch(/\d+ms|\d+\.\d+s|\d+m\s+\d+s/);
    });
  });

  describe('Short ID Extraction', () => {
    it('displays last 6 characters of run ID', () => {
      render(<RunList {...defaultProps} runs={mockRuns} />);
      expect(screen.getByText('#123456')).toBeInTheDocument();
      expect(screen.getByText('#789012')).toBeInTheDocument();
      expect(screen.getByText('#345678')).toBeInTheDocument();
    });

    it('handles runs without ID by using run_name', () => {
      const runWithoutId = { ...mockRuns[0], id: null };
      render(<RunList {...defaultProps} runs={[runWithoutId]} />);
      expect(screen.getByText(/#\w{6}/)).toBeInTheDocument();
    });

    it('handles runs with special characters in ID', () => {
      const run = { ...mockRuns[0], id: 'run-abc-123-def' };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('#123def')).toBeInTheDocument();
    });
  });

  describe('Timestamp Formatting', () => {
    it('formats timestamp from started_at field', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[0]]} />);
      // Should show time in HH:MM:SS format
      expect(screen.getByText(/\d{1,2}:\d{2}:\d{2}/)).toBeInTheDocument();
    });

    it('falls back to created_at when started_at is missing', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[1]]} />);
      expect(screen.getByText(/\d{1,2}:\d{2}:\d{2}/)).toBeInTheDocument();
    });

    it('parses timestamp from run_name format', () => {
      const run = {
        ...mockRuns[0],
        started_at: null,
        created_at: null,
        run_name: 'test_run_2026-05-07T10-07-34',
      };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText(/\d{1,2}:\d{2}:\d{2}/)).toBeInTheDocument();
    });

    it('shows em dash when no valid timestamp found', () => {
      const run = {
        ...mockRuns[0],
        started_at: null,
        created_at: null,
        run_name: 'test_run',
      };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('shows date and time for runs not from today', () => {
      const oldRun = {
        ...mockRuns[0],
        started_at: '2026-01-01T10:00:00Z',
      };
      render(<RunList {...defaultProps} runs={[oldRun]} />);
      // Date is formatted via toLocaleDateString({ month: 'short', day: 'numeric' }),
      // whose day/month ordering is locale-dependent (e.g. "1 Jan" or "Jan 1"),
      // followed by a "·" separator and a localized time string.
      expect(
        screen.getByText(/Jan.*1.*·.*\d{1,2}:\d{2}:\d{2}|1.*Jan.*·.*\d{1,2}:\d{2}:\d{2}/)
      ).toBeInTheDocument();
    });
  });

  describe('Status Display', () => {
    it('displays success status', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[0]]} />);
      expect(screen.getByText('success')).toBeInTheDocument();
    });

    it('displays error status', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[1]]} />);
      expect(screen.getByText('error')).toBeInTheDocument();
    });

    it('displays running status', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[2]]} />);
      expect(screen.getByText('running')).toBeInTheDocument();
    });

    it('displays timeout status', () => {
      render(<RunList {...defaultProps} runs={[mockRuns[3]]} />);
      expect(screen.getByText('timeout')).toBeInTheDocument();
    });

    it('displays unknown status when status is missing', () => {
      const run = { ...mockRuns[0], status: null };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('unknown')).toBeInTheDocument();
    });
  });

  describe('Selection', () => {
    it('highlights selected run', () => {
      render(
        <RunList {...defaultProps} runs={mockRuns} selectedRunName="test_run_2026-05-07T10-07-34" />
      );
      const listItems = screen.getAllByRole('listitem');
      expect(listItems[0].className).toContain('bg-muted');
    });

    it('does not highlight unselected runs', () => {
      render(
        <RunList {...defaultProps} runs={mockRuns} selectedRunName="test_run_2026-05-07T10-07-34" />
      );
      const listItems = screen.getAllByRole('listitem');
      const classNames1 = listItems[1].className.split(' ');
      const classNames2 = listItems[2].className.split(' ');
      expect(classNames1).not.toContain('bg-muted');
      expect(classNames2).not.toContain('bg-muted');
    });

    it('calls onSelect when run is clicked', () => {
      const onSelect = vi.fn();
      render(<RunList {...defaultProps} runs={mockRuns} onSelect={onSelect} />);

      const listItems = screen.getAllByRole('listitem');
      fireEvent.click(listItems[0]);

      expect(onSelect).toHaveBeenCalledWith(mockRuns[0]);
    });

    it('calls onSelect with correct run object', () => {
      const onSelect = vi.fn();
      render(<RunList {...defaultProps} runs={mockRuns} onSelect={onSelect} />);

      const listItems = screen.getAllByRole('listitem');
      fireEvent.click(listItems[2]);

      expect(onSelect).toHaveBeenCalledWith(mockRuns[2]);
    });
  });

  describe('Edge Cases', () => {
    it('handles runs with missing fields gracefully', () => {
      const minimalRun = {
        run_name: 'minimal_run',
      };
      render(<RunList {...defaultProps} runs={[minimalRun]} />);
      expect(screen.getByRole('listitem')).toBeInTheDocument();
    });

    it('handles empty run_name', () => {
      const run = { ...mockRuns[0], run_name: '', id: '' };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('#------')).toBeInTheDocument();
    });

    it('handles very long duration', () => {
      const run = { ...mockRuns[0], duration_seconds: 3661.5 };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('61m 2s')).toBeInTheDocument();
    });

    it('handles very short duration', () => {
      const run = { ...mockRuns[0], duration_seconds: 0.001 };
      render(<RunList {...defaultProps} runs={[run]} />);
      expect(screen.getByText('1ms')).toBeInTheDocument();
    });
  });
});
