import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../EmployeeAvatar', () => ({
  EmployeeAvatar: ({ name }) => <span data-testid="avatar">{name}</span>,
}));

vi.mock('../StatusPill', () => ({
  StatusPill: ({ status, enrollmentClosed }) => (
    <span data-testid="pill">
      {status}:{String(enrollmentClosed)}
    </span>
  ),
}));

vi.mock('@/lib/utils', () => ({ cn: (...a) => a.filter(Boolean).join(' ') }));

vi.mock('../../../common/data', () => ({
  DEP_COLORS: { spouse: '#s', father: '#f', mother: '#m', children: '#c' },
}));

vi.mock('../../../common/utils', () => ({
  isEnrollmentClosed: vi.fn(() => true),
}));

import { createColumns } from '../columns';

const emp = {
  id: 'e1',
  name: 'Alice',
  dept: 'Eng',
  status: 'approved',
  cost: 12000,
};

function renderCell(col, row) {
  return render(<div>{col.cell({ row: { original: row } })}</div>);
}

describe('createColumns', () => {
  it('returns the full set of columns', () => {
    const cols = createColumns('batch', false, {});
    const ids = cols.map((c) => c.accessorKey ?? c.id);
    expect(ids).toEqual([
      'name',
      'status',
      'spouse',
      'father',
      'mother',
      'children',
      'totalDependents',
      'cost',
    ]);
  });

  it('renders the employee name cell with avatar and dept', () => {
    const cols = createColumns('batch', false, {});
    const { getByText, getByTestId } = renderCell(cols[0], emp);
    expect(getByTestId('avatar')).toHaveTextContent('Alice');
    expect(getByText('Eng')).toBeInTheDocument();
  });

  it('uses batchEnrollmentClosed for status in batch mode', () => {
    const cols = createColumns('batch', true, {});
    const { getByTestId } = renderCell(cols[1], emp);
    expect(getByTestId('pill')).toHaveTextContent('approved:true');
  });

  it('falls back to isEnrollmentClosed for status in range mode', () => {
    const cols = createColumns('range', false, {});
    const { getByTestId } = renderCell(cols[1], emp);
    expect(getByTestId('pill')).toHaveTextContent('approved:true');
  });

  it('renders dependent counts and dashes for zero', () => {
    const deps = { e1: { spouse: 2, father: 0, mother: 1, children: 3 } };
    const cols = createColumns('batch', false, deps);
    const spouse = renderCell(cols[2], emp);
    expect(spouse.getByText('2')).toBeInTheDocument();
    const father = renderCell(cols[3], emp);
    expect(father.getByText('—')).toBeInTheDocument();
  });

  it('renders total dependents and premium', () => {
    const deps = { e1: { spouse: 1, father: 1, mother: 1, children: 1 } };
    const cols = createColumns('batch', false, deps);
    const total = renderCell(cols[6], emp);
    expect(total.getByText('4')).toBeInTheDocument();
    const premium = renderCell(cols[7], emp);
    expect(premium.container.textContent).toMatch(/₹|12,000/);
  });

  it('renders a dash for zero premium and zero total dependents', () => {
    const cols = createColumns('batch', false, {});
    const premium = renderCell(cols[7], { ...emp, cost: 0 });
    expect(premium.getByText('—')).toBeInTheDocument();
    const total = renderCell(cols[6], { ...emp });
    expect(total.getByText('0')).toBeInTheDocument();
  });
});
