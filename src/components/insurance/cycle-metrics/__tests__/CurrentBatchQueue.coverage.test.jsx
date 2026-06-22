import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import CurrentBatchQueue from '../CurrentBatchQueue';

const employees = [
  {
    id: '1',
    name: 'Alice Johnson',
    department: 'Engineering',
    plan: 'Gold PPO',
    submitted: '2026-06-01',
    status: 'Submitted',
    estCost: '$1,200',
  },
  {
    id: '2',
    name: 'Bob Smith',
    department: 'Sales',
    plan: 'Silver HMO',
    submitted: '2026-06-02',
    status: 'Under Clarification',
    estCost: '$800',
  },
];

describe('CurrentBatchQueue', () => {
  it('renders header with pending count and processing date', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="June 30, 2026" />);

    expect(screen.getByText('Current Batch Queue')).toBeInTheDocument();
    expect(screen.getByText('2 pending processing')).toBeInTheDocument();
    expect(screen.getByText('Processing on June 30, 2026')).toBeInTheDocument();
  });

  it('renders all column headers', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="June 30, 2026" />);

    ['Employee', 'Department', 'Plan', 'Submitted', 'Status', 'Est. Cost'].forEach((col) => {
      expect(screen.getByRole('columnheader', { name: col })).toBeInTheDocument();
    });
  });

  it('renders a row per employee with all field values', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="June 30, 2026" />);

    const rows = screen.getAllByRole('row');
    // 1 header row + 2 employee rows
    expect(rows).toHaveLength(3);

    expect(screen.getByText('Alice Johnson')).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();
    expect(screen.getByText('Gold PPO')).toBeInTheDocument();
    expect(screen.getByText('2026-06-01')).toBeInTheDocument();
    expect(screen.getByText('$1,200')).toBeInTheDocument();

    expect(screen.getByText('Bob Smith')).toBeInTheDocument();
    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.getByText('Silver HMO')).toBeInTheDocument();
    expect(screen.getByText('2026-06-02')).toBeInTheDocument();
    expect(screen.getByText('$800')).toBeInTheDocument();
  });

  it('renders both status variants and their styles', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="June 30, 2026" />);

    const submitted = screen.getByText('Submitted', { selector: 'span' });
    expect(submitted.className).toContain('bg-[#eff6ff]');

    const clarification = screen.getByText('Under Clarification', { selector: 'span' });
    expect(clarification.className).toContain('bg-[#fffbf0]');
  });

  it('computes avatar initials from employee name', () => {
    render(<CurrentBatchQueue employees={employees} processingDate="June 30, 2026" />);

    // Alice Johnson -> AJ, Bob Smith -> BS
    expect(screen.getByText('AJ')).toBeInTheDocument();
    expect(screen.getByText('BS')).toBeInTheDocument();
  });

  it('cycles avatar colors based on row index (modulo)', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      id: String(i),
      name: `User ${i}`,
      department: 'Dept',
      plan: 'Plan',
      submitted: 'today',
      status: 'Submitted',
      estCost: '$1',
    }));
    render(<CurrentBatchQueue employees={many} processingDate="soon" />);

    // index 0 and index 5 (5 % 5 = 0) share the first color
    const first = screen.getByText('U0');
    const sixth = screen.getByText('U5');
    expect(first.className).toContain('bg-[#f97316]');
    expect(sixth.className).toContain('bg-[#f97316]');
  });

  it('handles single-word name initials', () => {
    const single = [
      {
        id: 'x',
        name: 'Madonna',
        department: 'Music',
        plan: 'Pop',
        submitted: 'now',
        status: 'Submitted',
        estCost: '$0',
      },
    ];
    render(<CurrentBatchQueue employees={single} processingDate="soon" />);
    expect(screen.getByText('M')).toBeInTheDocument();
  });

  it('renders empty body and zero count when no employees', () => {
    render(<CurrentBatchQueue employees={[]} processingDate="never" />);

    expect(screen.getByText('0 pending processing')).toBeInTheDocument();
    // only the header row remains
    expect(screen.getAllByRole('row')).toHaveLength(1);
    expect(screen.getByText('Processing on never')).toBeInTheDocument();
  });

  it('places employee name within the same cell as its avatar', () => {
    render(<CurrentBatchQueue employees={[employees[0]]} processingDate="soon" />);
    const row = screen.getByText('Alice Johnson').closest('tr');
    expect(within(row).getByText('AJ')).toBeInTheDocument();
  });
});
