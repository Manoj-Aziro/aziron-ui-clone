import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/table', () => ({
  Table: ({ children }) => <table>{children}</table>,
  TableHeader: ({ children }) => <thead>{children}</thead>,
  TableBody: ({ children }) => <tbody>{children}</tbody>,
  TableRow: ({ children }) => <tr>{children}</tr>,
  TableHead: ({ children, className }) => <th className={className}>{children}</th>,
  TableCell: ({ children, className, colSpan }) => (
    <td className={className} colSpan={colSpan}>
      {children}
    </td>
  ),
}));

vi.mock('@tanstack/react-table', () => ({
  flexRender: (val) => (typeof val === 'function' ? val() : val),
}));

vi.mock('@/lib/utils', () => ({ cn: (...a) => a.filter(Boolean).join(' ') }));

import { EmployeeTable } from '../EmployeeTable';

function makeTable(rows) {
  const headers = [
    { id: 'name', column: { id: 'name', columnDef: { header: 'Name' } }, getContext: () => ({}) },
    { id: 'cost', column: { id: 'cost', columnDef: { header: 'Cost' } }, getContext: () => ({}) },
    {
      id: 'spouse',
      column: { id: 'spouse', columnDef: { header: 'Spouse' } },
      getContext: () => ({}),
    },
    {
      id: 'totalDependents',
      column: { id: 'totalDependents', columnDef: { header: 'Total' } },
      getContext: () => ({}),
    },
  ];
  return {
    getHeaderGroups: () => [{ id: 'hg', headers }],
    getRowModel: () => ({
      rows: rows.map((r, i) => ({
        id: `r${i}`,
        getVisibleCells: () =>
          headers.map((h) => ({
            id: `${h.id}-${i}`,
            column: { id: h.id, columnDef: { cell: () => r[h.id] } },
            getContext: () => ({}),
          })),
      })),
    }),
  };
}

describe('EmployeeTable', () => {
  it('renders headers and rows when there is data', () => {
    const table = makeTable([{ name: 'Alice', cost: '₹10', spouse: '1', totalDependents: '2' }]);
    render(<EmployeeTable table={table} hasData emptyMessage="none" />);
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Cost')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('renders the empty message when hasData is false', () => {
    const table = makeTable([]);
    render(<EmployeeTable table={table} hasData={false} emptyMessage="No employees found." />);
    expect(screen.getByText('No employees found.')).toBeInTheDocument();
  });
});
