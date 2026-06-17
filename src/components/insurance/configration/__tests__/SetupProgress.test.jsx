import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  AlertCircle: (p) => <span data-testid="alert-icon" {...p} />,
  CheckCircle2: (p) => <span data-testid="check-icon" {...p} />,
}));

import SetupProgress from '../SetupProgress';

// TODO(coverage): SetupProgress takes no props and seeds itself from hard-coded
// DEFAULT_* constants that are all valid, so the error-return branches in the
// module-private helpers (slabsValidationError lines 97/103/106-111, validateInsurer
// error paths) and the "not done" (AlertCircle) JSX branch are unreachable from a
// render test. Branch coverage is capped at ~61% until the component accepts data
// via props or the helpers are exported and unit-tested directly. Left partial.
describe('SetupProgress', () => {
  it('renders setup progress summary', () => {
    render(<SetupProgress />);
    expect(screen.getByText('Setup progress')).toBeInTheDocument();
  });

  it('renders all setup items', () => {
    render(<SetupProgress />);
    expect(screen.getByText('Insurer & contacts')).toBeInTheDocument();
    expect(screen.getByText('Default coverage')).toBeInTheDocument();
    expect(screen.getByText('Premium by age')).toBeInTheDocument();
    expect(screen.getByText('Enrollment windows')).toBeInTheDocument();
  });

  it('renders an accessible status region', () => {
    render(<SetupProgress />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-label', expect.stringContaining('Setup progress'));
  });

  it('shows the completed count out of total', () => {
    render(<SetupProgress />);
    // default insurer/coverage/premium/windows all valid -> 4 of 4
    expect(screen.getByText(/of 4 complete/)).toBeInTheDocument();
  });

  it('renders check icons for completed items', () => {
    render(<SetupProgress />);
    expect(screen.getAllByTestId('check-icon').length).toBeGreaterThan(0);
  });
});
