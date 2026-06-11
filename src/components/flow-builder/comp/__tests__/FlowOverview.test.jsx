import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FlowOverview from '../FlowOverview';

// --- icons (mock small) ---
vi.mock('lucide-react', () => ({
  Play: (props) => <span data-testid="icon-play" {...props} />,
  ChevronDown: (props) => <span data-testid="icon-chevron-down" {...props} />,
  ChevronUp: (props) => <span data-testid="icon-chevron-up" {...props} />,
  AlertCircle: (props) => <span data-testid="icon-alert" {...props} />,
  Clock: (props) => <span data-testid="icon-clock" {...props} />,
  Info: (props) => <span data-testid="icon-info" {...props} />,
  Activity: (props) => <span data-testid="icon-activity" {...props} />,
  Timer: (props) => <span data-testid="icon-timer" {...props} />,
  BarChart3: (props) => <span data-testid="icon-barchart" {...props} />,
}));

// --- UI primitives ---
vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));
vi.mock('@/components/ui/separator', () => ({
  Separator: ({ className }) => <hr data-testid="separator" className={className} />,
}));

// --- selectors (provide test-controlled values) ---
let mockFlow = null;
let mockIsLoading = false;
let mockExecutionsRaw = null;
vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectFlowOverview: () => mockFlow,
  selectIsFlowHydrationLoading: () => mockIsLoading,
  selectFlowExecutionsRaw: () => mockExecutionsRaw,
}));

// --- hooks ---
vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) => selector(),
}));

// --- utils & metrics ---
vi.mock('../utils', () => ({
  getTimeAgo: (v) => `ago:${String(v)}`,
}));

const defaultMetrics = {
  metrics: {
    avgRunsPerDay: 2,
    latency: { p50: '10ms', p95: '50ms' },
    successRate: 92,
    successRateWindow: '30d',
  },
  sparklines: { successRate: [80, 90, 92], totalRuns: [1, 2, 3] },
};

// Mock the module at the actual path
vi.mock('../../flowMetrics', () => ({
  buildFlowOverflowMetrics: vi.fn(() => defaultMetrics),
}));

// import mocked helper for per-test control
import { buildFlowOverflowMetrics } from '../../flowMetrics';

describe('FlowOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFlow = null;
    mockIsLoading = false;
    mockExecutionsRaw = null;
  });

  it('renders loading skeletons when hydration is loading', () => {
    mockIsLoading = true;
    render(<FlowOverview />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders empty state when flow has no runs (virgin)', () => {
    mockFlow = { runs: 0, status: 'idle', name: 'Untitled Flow', description: '' };
    mockExecutionsRaw = { executions: [] };
    render(<FlowOverview />);

    expect(screen.getByText('No run data yet')).toBeInTheDocument();
    // Insight for idle state
    expect(screen.getByText(/Flow is idle/)).toBeInTheDocument();
    // Details shown by default
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Untitled Flow')).toBeInTheDocument();
  });

  it('toggles details meta section when Details button clicked', () => {
    mockFlow = { runs: 0, status: 'idle', name: 'My Flow', description: 'Desc' };
    mockExecutionsRaw = { executions: [] };
    render(<FlowOverview />);

    const detailsBtn = screen.getByRole('button', { name: /Details/i });
    // Name visible initially
    expect(screen.getByText('My Flow')).toBeInTheDocument();

    fireEvent.click(detailsBtn);
    // After click, details collapsed -> name not visible
    expect(screen.queryByText('My Flow')).not.toBeInTheDocument();
  });

  it('renders metrics when flow has runs', () => {
    mockFlow = { runs: 5, status: 'completed', name: 'Active Flow', description: 'x' };
    mockExecutionsRaw = { executions: [{}, {}, {}] };
    // make metrics return known values
    buildFlowOverflowMetrics.mockReturnValueOnce({
      metrics: {
        avgRunsPerDay: 4,
        latency: { p50: '12ms', p95: '60ms' },
        successRate: 97,
        successRateWindow: '7d',
      },
      sparklines: { successRate: [95, 96, 97], totalRuns: [2, 3, 5] },
    });

    render(<FlowOverview />);

    // Success rate displayed
    expect(screen.getByText('97%')).toBeInTheDocument();
    // avg runs displayed in footer
    expect(screen.getByText(/~4\/day avg/)).toBeInTheDocument();
    // latency p50 and p95
    expect(screen.getByText('12ms')).toBeInTheDocument();
    expect(screen.getByText('60ms')).toBeInTheDocument();
  });

  it('shows error insight and computes step health when flow status is error', () => {
    mockFlow = {
      runs: 2,
      status: 'error',
      name: 'Err Flow',
      steps: [{ data: { label: 's1' } }, { data: { label: 's2' } }],
    };
    mockExecutionsRaw = { executions: [{}, {}] };

    buildFlowOverflowMetrics.mockReturnValueOnce({
      metrics: {
        avgRunsPerDay: 1,
        latency: { p50: '5ms', p95: '20ms' },
        successRate: 50,
        successRateWindow: '7d',
      },
      sparklines: { successRate: [40, 45], totalRuns: [1, 1] },
    });

    render(<FlowOverview />);

    // Error insight text should be shown
    expect(screen.getByText(/58% of recent failures/)).toBeInTheDocument();
  });

  it('shows success-rate-below-90 insight when not error/idle/completed and successRate < 90', () => {
    mockFlow = {
      runs: 3,
      status: 'inprogress',
      name: 'Inprog Flow',
      steps: [{ data: { label: 'only' } }],
    };
    mockExecutionsRaw = { executions: [{}, {}, {}] };

    buildFlowOverflowMetrics.mockReturnValueOnce({
      metrics: {
        avgRunsPerDay: 2,
        latency: { p50: '8ms', p95: '30ms' },
        successRate: 85,
        successRateWindow: '14d',
      },
      sparklines: { successRate: [80, 85], totalRuns: [1, 2] },
    });

    render(<FlowOverview />);

    expect(screen.getByText(/Success rate below 90%/)).toBeInTheDocument();
  });

  it('renders correct successLabel for threshold buckets', () => {
    mockFlow = { runs: 4, status: 'completed', name: 'Label Flow' };
    mockExecutionsRaw = { executions: [{}] };

    // >=95 -> ↑ Healthy
    buildFlowOverflowMetrics.mockReturnValueOnce({
      metrics: {
        avgRunsPerDay: 2,
        latency: { p50: '1', p95: '2' },
        successRate: 97,
        successRateWindow: '7d',
      },
      sparklines: { successRate: [95, 97], totalRuns: [1, 2] },
    });
    render(<FlowOverview />);
    expect(screen.getByText('↑ Healthy')).toBeInTheDocument();

    // 80-94 -> ↓ Below target
    buildFlowOverflowMetrics.mockReturnValueOnce({
      metrics: {
        avgRunsPerDay: 2,
        latency: { p50: '1', p95: '2' },
        successRate: 85,
        successRateWindow: '7d',
      },
      sparklines: { successRate: [83, 85], totalRuns: [1, 2] },
    });
    render(<FlowOverview />);
    expect(screen.getByText('↓ Below target')).toBeInTheDocument();

    // <80 -> ↓ Needs attention
    buildFlowOverflowMetrics.mockReturnValueOnce({
      metrics: {
        avgRunsPerDay: 2,
        latency: { p50: '1', p95: '2' },
        successRate: 75,
        successRateWindow: '7d',
      },
      sparklines: { successRate: [70, 75], totalRuns: [1, 2] },
    });
    render(<FlowOverview />);
    expect(screen.getByText('↓ Needs attention')).toBeInTheDocument();
  });
});
