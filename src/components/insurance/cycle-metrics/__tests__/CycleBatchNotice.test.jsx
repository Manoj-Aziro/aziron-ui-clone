import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({ Workflow: () => <svg data-testid="workflow-icon" /> }));

import CycleBatchNotice from '../CycleBatchNotice';

describe('CycleBatchNotice', () => {
  it('renders the title and message', () => {
    render(<CycleBatchNotice title="Batch Logic" message="All submissions batched." />);
    expect(screen.getByText('Batch Logic')).toBeInTheDocument();
    expect(screen.getByText('All submissions batched.')).toBeInTheDocument();
    expect(screen.getByTestId('workflow-icon')).toBeInTheDocument();
  });
});
