import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  useSignalHygiene: vi.fn(),
  hygieneReportProps: null,
}));

vi.mock('@/pages/Signal/hooks/useSignalHygiene', () => ({
  useSignalHygiene: () => mocks.useSignalHygiene(),
}));

// HygieneReport is the only child this page renders — stub it (owned by
// another agent's batch of component tests) and capture the props it's given.
vi.mock('@/components/signal/HygieneReport', () => ({
  default: (props) => {
    mocks.hygieneReportProps = props;
    return <div data-testid="hygiene-report">hygiene-report-stub</div>;
  },
}));

import SignalHygiene from '../SignalHygiene';

function setHook(overrides = {}) {
  mocks.useSignalHygiene.mockReturnValue({
    hygiene: null,
    loading: false,
    error: null,
    lastUpdated: null,
    reload: vi.fn(),
    ...overrides,
  });
}

describe('SignalHygiene', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hygieneReportProps = null;
  });

  it('shows the skeleton while loading with no prior hygiene report', () => {
    setHook({ loading: true, hygiene: null });
    render(<SignalHygiene />);
    expect(screen.getByLabelText('Loading alert hygiene')).toBeInTheDocument();
  });

  it('shows an error panel with a retry action when loading failed with no data yet', () => {
    const reload = vi.fn();
    setHook({ error: new Error('hygiene service unreachable'), hygiene: null, reload });
    render(<SignalHygiene />);
    expect(screen.getByText('hygiene service unreachable')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(reload).toHaveBeenCalled();
  });

  it('falls back to a generic error message when the error has none', () => {
    setHook({ error: {}, hygiene: null });
    render(<SignalHygiene />);
    expect(screen.getByText('Failed to load alert hygiene')).toBeInTheDocument();
  });

  it('renders the hygiene report once data arrives, passing it straight through', () => {
    const hygiene = {
      recommendations: ['Silence noisy-signature-1'],
      noisiest: [{ signature: 'noisy-signature-1', count: 42 }],
    };
    setHook({ hygiene });
    render(<SignalHygiene />);
    expect(screen.getByTestId('hygiene-report')).toBeInTheDocument();
    expect(mocks.hygieneReportProps.hygiene).toEqual(hygiene);
  });

  it('renders the report even when the hygiene payload is empty', () => {
    setHook({ hygiene: {} });
    render(<SignalHygiene />);
    expect(screen.getByTestId('hygiene-report')).toBeInTheDocument();
    expect(mocks.hygieneReportProps.hygiene).toEqual({});
  });

  it('keeps showing the report during a quiet background poll instead of the skeleton', () => {
    setHook({ hygiene: { recommendations: [] }, loading: true });
    render(<SignalHygiene />);
    expect(screen.queryByLabelText('Loading alert hygiene')).not.toBeInTheDocument();
    expect(screen.getByTestId('hygiene-report')).toBeInTheDocument();
  });

  it('calls reload when the Refresh button is clicked', () => {
    const reload = vi.fn();
    setHook({ hygiene: { recommendations: [] }, reload });
    render(<SignalHygiene />);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(reload).toHaveBeenCalled();
  });
});
