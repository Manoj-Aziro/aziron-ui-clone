import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { createColumns } from '../columns';
import { DEP_COLORS } from '../../../common/data';

/**
 * Helper: renders a column's cell for a given row object.
 * The cell receives the react-table-shaped argument { row: { original } }.
 */
function renderCell(column, original) {
  const Cell = () => column.cell({ row: { original } });
  return render(<Cell />);
}

function findColumn(columns, key) {
  return columns.find((c) => c.id === key || c.accessorKey === key);
}

const baseEmployee = {
  id: 1,
  name: 'Jane Doe',
  dept: 'Engineering',
  status: 'pending',
  cost: 12345,
  deadline: '2030-01-01',
};

afterEach(() => cleanup());

describe('createColumns', () => {
  it('returns the expected set of columns with headers', () => {
    const columns = createColumns('batch', false, {});
    const ids = columns.map((c) => c.id ?? c.accessorKey);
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
    expect(findColumn(columns, 'name').header).toBe('Employee');
    expect(findColumn(columns, 'status').header).toBe('Status');
    expect(findColumn(columns, 'spouse').header).toBe('Spouse');
    expect(findColumn(columns, 'father').header).toBe('Father');
    expect(findColumn(columns, 'mother').header).toBe('Mother');
    expect(findColumn(columns, 'children').header).toBe('Children');
    expect(findColumn(columns, 'totalDependents').header).toBe('Total dependents');
    expect(findColumn(columns, 'cost').header).toBe('Premium');
  });

  it('defaults employeeDependents to an empty object when not provided', () => {
    const columns = createColumns('range', false);
    const spouse = findColumn(columns, 'spouse');
    // Missing employee id falls back to all-zero dependents -> em dash
    renderCell(spouse, baseEmployee);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('name column cell', () => {
  it('renders employee name, department and avatar initials', () => {
    const columns = createColumns('batch', false, {});
    const name = findColumn(columns, 'name');
    renderCell(name, baseEmployee);
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();
    // EmployeeAvatar renders uppercased initials of the name
    expect(screen.getByText('JD')).toBeInTheDocument();
  });
});

describe('status column cell', () => {
  it('uses batchEnrollmentClosed when filterMode is "batch"', () => {
    // status approved -> StatusPill shows "Enrolled" regardless of closed flag
    const columns = createColumns('batch', true, {});
    const status = findColumn(columns, 'status');
    renderCell(status, { ...baseEmployee, status: 'approved' });
    expect(screen.getByText('Enrolled')).toBeInTheDocument();
  });

  it('shows "Did not enroll" when batch enrollment is closed and status is missed-eligible', () => {
    const columns = createColumns('batch', true, {});
    const status = findColumn(columns, 'status');
    renderCell(status, { ...baseEmployee, status: 'not_accessed' });
    expect(screen.getByText('Did not enroll')).toBeInTheDocument();
  });

  it('shows "Pending" when batch enrollment is open', () => {
    const columns = createColumns('batch', false, {});
    const status = findColumn(columns, 'status');
    renderCell(status, { ...baseEmployee, status: 'not_accessed' });
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('computes enrollment closed per-employee when filterMode is not "batch"', () => {
    const columns = createColumns('range', true, {});
    const status = findColumn(columns, 'status');
    // Past deadline => enrollment closed => not_accessed becomes "Did not enroll"
    renderCell(status, { ...baseEmployee, status: 'not_accessed', deadline: '2000-01-01' });
    expect(screen.getByText('Did not enroll')).toBeInTheDocument();
  });

  it('per-employee future deadline keeps status pending', () => {
    const columns = createColumns('range', true, {});
    const status = findColumn(columns, 'status');
    renderCell(status, { ...baseEmployee, status: 'not_accessed', deadline: '2099-01-01' });
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
});

describe('dependent column cells', () => {
  const employeeDependents = {
    1: { spouse: 1, father: 2, mother: 0, children: 3 },
  };

  it('renders the count with the dependent color when count is truthy', () => {
    const columns = createColumns('batch', false, employeeDependents);
    const spouse = findColumn(columns, 'spouse');
    const { container } = renderCell(spouse, baseEmployee);
    const el = screen.getByText('1');
    expect(el).toBeInTheDocument();
    // Color comes from DEP_COLORS.spouse
    expect(el).toHaveStyle({ color: DEP_COLORS.spouse });
    expect(container.querySelector('.font-semibold')).toBeTruthy();
  });

  it('renders the father count', () => {
    const columns = createColumns('batch', false, employeeDependents);
    renderCell(findColumn(columns, 'father'), baseEmployee);
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('renders em dash when a dependent count is zero', () => {
    const columns = createColumns('batch', false, employeeDependents);
    // mother is 0
    renderCell(findColumn(columns, 'mother'), baseEmployee);
    const dash = screen.getByText('—');
    expect(dash).toBeInTheDocument();
    expect(dash).toHaveClass('text-muted-foreground');
  });

  it('renders the children count', () => {
    const columns = createColumns('batch', false, employeeDependents);
    renderCell(findColumn(columns, 'children'), baseEmployee);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('falls back to all-zero dependents for an unknown employee id', () => {
    const columns = createColumns('batch', false, employeeDependents);
    renderCell(findColumn(columns, 'spouse'), { ...baseEmployee, id: 999 });
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('totalDependents column cell', () => {
  it('sums all dependents and uses primary text when total > 0', () => {
    const columns = createColumns('batch', false, {
      1: { spouse: 1, father: 2, mother: 1, children: 3 },
    });
    renderCell(findColumn(columns, 'totalDependents'), baseEmployee);
    const total = screen.getByText('7');
    expect(total).toBeInTheDocument();
    expect(total).toHaveClass('text-primary');
    expect(total).not.toHaveClass('text-muted-foreground');
  });

  it('shows 0 with muted text when there are no dependents', () => {
    const columns = createColumns('batch', false, {
      1: { spouse: 0, father: 0, mother: 0, children: 0 },
    });
    renderCell(findColumn(columns, 'totalDependents'), baseEmployee);
    const total = screen.getByText('0');
    expect(total).toBeInTheDocument();
    expect(total).toHaveClass('text-muted-foreground');
    expect(total).not.toHaveClass('text-primary');
  });
});

describe('cost (Premium) column cell', () => {
  it('formats positive cost as INR currency with no decimals', () => {
    const columns = createColumns('batch', false, {});
    renderCell(findColumn(columns, 'cost'), { ...baseEmployee, cost: 50000 });
    const expected = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(50000);
    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it('renders em dash when cost is zero', () => {
    const columns = createColumns('batch', false, {});
    renderCell(findColumn(columns, 'cost'), { ...baseEmployee, cost: 0 });
    expect(screen.getByText('—')).toHaveClass('text-muted-foreground');
  });

  it('renders em dash when cost is negative', () => {
    const columns = createColumns('batch', false, {});
    renderCell(findColumn(columns, 'cost'), { ...baseEmployee, cost: -5 });
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
