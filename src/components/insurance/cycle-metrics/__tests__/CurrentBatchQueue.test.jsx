import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CurrentBatchQueue from '../CurrentBatchQueue';

const employees = [
  {
    id: 1,
    name: 'Carla Ruiz',
    department: 'Finance',
    plan: 'Couple',
    submitted: 'May 3',
    status: 'Under Clarification',
    estCost: '$610',
  },
  {
    id: 2,
    name: 'David Chen',
    department: 'HR',
    plan: 'Individual',
    submitted: 'May 7',
    status: 'Submitted',
    estCost: '$340',
  },
];

describe('CurrentBatchQueue', () => {
  it('renders the header with pending count and processing date', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="May 15, 2026" />);
    expect(screen.getByText('Current Batch Queue')).toBeInTheDocument();
    expect(screen.getByText('2 pending processing')).toBeInTheDocument();
    expect(screen.getByText('Processing on May 15, 2026')).toBeInTheDocument();
  });

  it('renders a row with avatar initials per employee', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="May 15, 2026" />);
    expect(screen.getByText('Carla Ruiz')).toBeInTheDocument();
    expect(screen.getByText('David Chen')).toBeInTheDocument();
    expect(screen.getByText('CR')).toBeInTheDocument();
    expect(screen.getByText('DC')).toBeInTheDocument();
    expect(screen.getByText('Under Clarification')).toBeInTheDocument();
    // "Submitted" appears both as a column header and a status pill
    expect(screen.getAllByText('Submitted').length).toBeGreaterThan(1);
  });

  it('renders an empty queue without crashing', () => {
    render(<CurrentBatchQueue employees={[]} processingDate="May 15, 2026" />);
    expect(screen.getByText('0 pending processing')).toBeInTheDocument();
  });
});
