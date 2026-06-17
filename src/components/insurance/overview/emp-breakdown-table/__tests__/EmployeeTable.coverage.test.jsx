import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';

import { EmployeeTable } from '../EmployeeTable';

// Columns that exercise every branch of getCellAlignment:
//  - name      -> default ('text-left')
//  - cost      -> 'pr-5 text-right'
//  - totalDependents -> 'text-right'
//  - spouse/father/mother/children -> 'text-center'
const columns = [
  { id: 'name', accessorKey: 'name', header: 'Name', cell: (ctx) => ctx.getValue() },
  { id: 'cost', accessorKey: 'cost', header: 'Cost', cell: (ctx) => ctx.getValue() },
  {
    id: 'totalDependents',
    accessorKey: 'totalDependents',
    header: 'Total Dependents',
    cell: (ctx) => ctx.getValue(),
  },
  { id: 'spouse', accessorKey: 'spouse', header: 'Spouse', cell: (ctx) => ctx.getValue() },
  { id: 'father', accessorKey: 'father', header: 'Father', cell: (ctx) => ctx.getValue() },
  { id: 'mother', accessorKey: 'mother', header: 'Mother', cell: (ctx) => ctx.getValue() },
  { id: 'children', accessorKey: 'children', header: 'Children', cell: (ctx) => ctx.getValue() },
];

const sampleRows = [
  {
    name: 'Alice',
    cost: '$100',
    totalDependents: '2',
    spouse: 'Yes',
    father: 'No',
    mother: 'No',
    children: '2',
  },
  {
    name: 'Bob',
    cost: '$200',
    totalDependents: '0',
    spouse: 'No',
    father: 'No',
    mother: 'No',
    children: '0',
  },
];

function TableHarness({ data, hasData, emptyMessage }) {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
  return <EmployeeTable table={table} hasData={hasData} emptyMessage={emptyMessage} />;
}

describe('EmployeeTable', () => {
  it('renders header cells from the table column definitions', () => {
    render(<TableHarness data={sampleRows} hasData emptyMessage="No employees" />);

    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Cost')).toBeInTheDocument();
    expect(screen.getByText('Total Dependents')).toBeInTheDocument();
    expect(screen.getByText('Spouse')).toBeInTheDocument();
    expect(screen.getByText('Father')).toBeInTheDocument();
    expect(screen.getByText('Mother')).toBeInTheDocument();
    expect(screen.getByText('Children')).toBeInTheDocument();
  });

  it('renders a data row for each table row when hasData is true', () => {
    render(<TableHarness data={sampleRows} hasData emptyMessage="No employees" />);

    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('$100')).toBeInTheDocument();
    expect(screen.getByText('$200')).toBeInTheDocument();

    // header row + 2 data rows
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('applies correct alignment classes to header cells per column', () => {
    render(<TableHarness data={sampleRows} hasData emptyMessage="No employees" />);

    const nameHeader = screen.getByText('Name').closest('th');
    const costHeader = screen.getByText('Cost').closest('th');
    const totalHeader = screen.getByText('Total Dependents').closest('th');
    const spouseHeader = screen.getByText('Spouse').closest('th');
    const fatherHeader = screen.getByText('Father').closest('th');
    const motherHeader = screen.getByText('Mother').closest('th');
    const childrenHeader = screen.getByText('Children').closest('th');

    // default branch
    expect(nameHeader.className).toContain('text-left');
    // cost branch
    expect(costHeader.className).toContain('pr-5');
    expect(costHeader.className).toContain('text-right');
    // totalDependents branch
    expect(totalHeader.className).toContain('text-right');
    expect(totalHeader.className).not.toContain('pr-5');
    // spouse/father/mother/children branch
    expect(spouseHeader.className).toContain('text-center');
    expect(fatherHeader.className).toContain('text-center');
    expect(motherHeader.className).toContain('text-center');
    expect(childrenHeader.className).toContain('text-center');
  });

  it('applies correct alignment classes to body cells per column', () => {
    render(<TableHarness data={sampleRows} hasData emptyMessage="No employees" />);

    const costCell = screen.getByText('$100').closest('td');
    expect(costCell.className).toContain('pr-5');
    expect(costCell.className).toContain('text-right');

    const nameCell = screen.getByText('Alice').closest('td');
    expect(nameCell.className).toContain('text-left');

    const spouseCell = screen.getByText('Yes').closest('td');
    expect(spouseCell.className).toContain('text-center');
  });

  it('renders the empty message row when hasData is false', () => {
    render(<TableHarness data={[]} hasData={false} emptyMessage="No employees found" />);

    expect(screen.getByText('No employees found')).toBeInTheDocument();
    // header still renders
    expect(screen.getByText('Name')).toBeInTheDocument();
    // no data rows: header row + single empty-message row
    expect(screen.getAllByRole('row')).toHaveLength(2);
    // the data cells should not be present
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('renders the empty message cell spanning the table', () => {
    render(<TableHarness data={[]} hasData={false} emptyMessage="Nothing here" />);

    const emptyCell = screen.getByText('Nothing here').closest('td');
    expect(emptyCell).toHaveAttribute('colspan', '8');
  });

  it('renders no body rows other than empty when data is empty but hasData false', () => {
    const { container } = render(
      <TableHarness data={[]} hasData={false} emptyMessage="Empty" />
    );
    const tbody = container.querySelector('tbody');
    expect(within(tbody).getByText('Empty')).toBeInTheDocument();
  });
});
