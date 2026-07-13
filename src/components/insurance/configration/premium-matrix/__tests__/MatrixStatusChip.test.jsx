import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const utilMocks = vi.hoisted(() => ({ status: { ok: true, error: null } }));

vi.mock('../utils', () => ({
  getPremiumMatrixStatus: () => utilMocks.status,
}));

vi.mock('lucide-react', () => ({
  AlertCircle: (p) => <span data-testid="alert-icon" {...p} />,
  CheckCircle2: (p) => <span data-testid="check-icon" {...p} />,
}));

import MatrixStatusChip from '../MatrixStatusChip';

const MATRIX = { ageBands: [], coverageColumns: [] };

describe('MatrixStatusChip', () => {
  it('renders the complete chip when status is ok', () => {
    utilMocks.status = { ok: true, error: null };
    render(<MatrixStatusChip matrix={MATRIX} />);
    expect(screen.getByText('Complete')).toBeInTheDocument();
    expect(screen.getByTestId('check-icon')).toBeInTheDocument();
  });

  it('renders the needs-attention chip when status is not ok', () => {
    utilMocks.status = { ok: false, error: 'Missing premium' };
    render(<MatrixStatusChip matrix={MATRIX} />);
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
    expect(screen.getByTestId('alert-icon')).toBeInTheDocument();
  });

  it('handles a null error gracefully on the attention chip', () => {
    utilMocks.status = { ok: false, error: null };
    render(<MatrixStatusChip matrix={MATRIX} />);
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
  });
});
