import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/icons/flow-tile-icon', () => ({
  FlowTileIcon: (props) => <svg data-testid="flow-tile-icon" {...props} />,
}));

import CycleBatchNotice from '../CycleBatchNotice';

describe('CycleBatchNotice', () => {
  it('renders the title and message', () => {
    render(<CycleBatchNotice title="Batch Logic" message="All submissions batched." />);
    expect(screen.getByText('Batch Logic')).toBeInTheDocument();
    expect(screen.getByText('All submissions batched.')).toBeInTheDocument();
    expect(screen.getByTestId('flow-tile-icon')).toBeInTheDocument();
  });
});
