import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

import DataTableWidget from '../DataTableWidget';

function makeRows(n, prefix = 'Name') {
  return Array.from({ length: n }, (_, i) => ({
    name: `${prefix}${i}`,
    amount: i,
  }));
}

describe('DataTableWidget', () => {
  it('renders "No data" when there are no rows', () => {
    render(<DataTableWidget widget={{ config: {} }} rows={[]} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('renders "No data" when columns cannot be derived (empty row object array via widget.data fallback)', () => {
    // rows not an array -> falls back to widget.data, which is empty -> No data
    render(<DataTableWidget widget={{ config: {}, data: [] }} rows={null} />);
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('falls back to widget.data when rows is not an array', () => {
    const widget = {
      config: {},
      data: [{ name: 'Alice', amount: 5 }],
    };
    render(<DataTableWidget widget={widget} rows={undefined} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('derives columns from the first row when no config.columns provided', () => {
    const rows = [{ name: 'Bob', amount: 10 }];
    render(<DataTableWidget widget={{ config: {} }} rows={rows} />);
    expect(screen.getByText('name')).toBeInTheDocument();
    expect(screen.getByText('amount')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('normalizes string columns from config', () => {
    const rows = [{ name: 'Carol', amount: 1 }];
    render(
      <DataTableWidget widget={{ config: { columns: ['name'] } }} rows={rows} />
    );
    expect(screen.getByText('name')).toBeInTheDocument();
    // only the name column rendered; amount header should not exist
    expect(screen.queryByText('amount')).not.toBeInTheDocument();
  });

  it('normalizes object columns with explicit label and falls back to key when label missing', () => {
    const rows = [{ a: 1, b: 2 }];
    render(
      <DataTableWidget
        widget={{
          config: {
            columns: [
              { key: 'a', label: 'Alpha' },
              { key: 'b' }, // no label -> falls back to key
            ],
          },
        }}
        rows={rows}
      />
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('b')).toBeInTheDocument();
  });

  it('formats currency, percent, numbers, blanks, and strings via formatCell', () => {
    const rows = [
      {
        money: 1234.5,
        pct: 12.5,
        plain: 1000,
        empty: '',
        nul: null,
        text: 'hello',
        numericString: '42',
        bool: true,
      },
    ];
    render(
      <DataTableWidget
        widget={{
          config: {
            columns: [
              { key: 'money', label: 'Money', format: '$' },
              { key: 'pct', label: 'Pct', format: '%' },
              { key: 'plain', label: 'Plain' },
              { key: 'empty', label: 'Empty' },
              { key: 'nul', label: 'Nul' },
              { key: 'text', label: 'Text' },
              { key: 'numericString', label: 'NumStr' },
              { key: 'bool', label: 'Bool' },
            ],
          },
        }}
        rows={rows}
      />
    );

    expect(screen.getByText('$1,234.5')).toBeInTheDocument();
    expect(screen.getByText('12.5%')).toBeInTheDocument();
    expect(screen.getByText('1,000')).toBeInTheDocument(); // plain number formatted
    expect(screen.getByText('hello')).toBeInTheDocument(); // string passthrough
    expect(screen.getByText('42')).toBeInTheDocument(); // numeric string formatted (toLocaleString of 42)
    // boolean -> not numeric, String(true)
    expect(screen.getByText('true')).toBeInTheDocument();
  });

  it('formats currency/percent as plain string when value is non-numeric', () => {
    const rows = [{ money: 'N/A', pct: 'n/a' }];
    render(
      <DataTableWidget
        widget={{
          config: {
            columns: [
              { key: 'money', label: 'Money', format: '$' },
              { key: 'pct', label: 'Pct', format: '%' },
            ],
          },
        }}
        rows={rows}
      />
    );
    // format does not apply because not numeric -> raw string
    expect(screen.getByText('N/A')).toBeInTheDocument();
    expect(screen.getByText('n/a')).toBeInTheDocument();
  });

  it('shows search input only when searchable and filters rows', () => {
    const rows = [
      { name: 'Apple', amount: 1 },
      { name: 'Banana', amount: 2 },
    ];
    render(
      <DataTableWidget
        widget={{ config: { searchable: true } }}
        rows={rows}
      />
    );
    const input = screen.getByLabelText('Search table');
    expect(input).toBeInTheDocument();
    expect(screen.getByText('Apple')).toBeInTheDocument();
    expect(screen.getByText('Banana')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'app' } });
    expect(screen.getByText('Apple')).toBeInTheDocument();
    expect(screen.queryByText('Banana')).not.toBeInTheDocument();
  });

  it('does not render search input when not searchable', () => {
    const rows = [{ name: 'X', amount: 1 }];
    render(<DataTableWidget widget={{ config: {} }} rows={rows} />);
    expect(screen.queryByLabelText('Search table')).not.toBeInTheDocument();
  });

  it('search with only whitespace returns all data (no filtering)', () => {
    const rows = [
      { name: 'Apple', amount: 1 },
      { name: 'Banana', amount: 2 },
    ];
    render(
      <DataTableWidget widget={{ config: { searchable: true } }} rows={rows} />
    );
    const input = screen.getByLabelText('Search table');
    fireEvent.change(input, { target: { value: '   ' } });
    expect(screen.getByText('Apple')).toBeInTheDocument();
    expect(screen.getByText('Banana')).toBeInTheDocument();
  });

  it('sorts ascending then descending, and resets when sorting a new column', () => {
    const rows = [
      { name: 'Charlie', amount: 30 },
      { name: 'Alice', amount: 10 },
      { name: 'Bob', amount: 20 },
    ];
    render(
      <DataTableWidget
        widget={{ config: { sortable: true } }}
        rows={rows}
      />
    );

    const nameHeader = screen.getByText('name').closest('th');
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');

    // first click -> ascending
    fireEvent.click(nameHeader);
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
    let bodyRows = screen.getAllByRole('row').slice(1); // drop header row
    let firstCell = within(bodyRows[0]).getAllByRole('cell')[0];
    expect(firstCell).toHaveTextContent('Alice');

    // second click -> descending
    fireEvent.click(nameHeader);
    expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
    bodyRows = screen.getAllByRole('row').slice(1);
    firstCell = within(bodyRows[0]).getAllByRole('cell')[0];
    expect(firstCell).toHaveTextContent('Charlie');

    // sort a different column -> resets to ascending for that column
    const amountHeader = screen.getByText('amount').closest('th');
    fireEvent.click(amountHeader);
    expect(amountHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');
    bodyRows = screen.getAllByRole('row').slice(1);
    const amtCell = within(bodyRows[0]).getAllByRole('cell')[1];
    expect(amtCell).toHaveTextContent('10');
  });

  it('does nothing on header click when not sortable', () => {
    const rows = [
      { name: 'Beta', amount: 2 },
      { name: 'Alpha', amount: 1 },
    ];
    render(<DataTableWidget widget={{ config: {} }} rows={rows} />);
    const nameHeader = screen.getByText('name').closest('th');
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');
    // clicking should not throw and order stays the same
    fireEvent.click(nameHeader);
    const bodyRows = screen.getAllByRole('row').slice(1);
    const firstCell = within(bodyRows[0]).getAllByRole('cell')[0];
    expect(firstCell).toHaveTextContent('Beta');
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');
  });

  it('paginates with default page size of 8 and navigates Prev/Next', () => {
    const rows = makeRows(20);
    render(<DataTableWidget widget={{ config: {} }} rows={rows} />);

    expect(screen.getByText(/page 1 of 3/i)).toBeInTheDocument();
    const prev = screen.getByRole('button', { name: 'Prev' });
    const next = screen.getByRole('button', { name: 'Next' });
    expect(prev).toBeDisabled();
    expect(next).not.toBeDisabled();
    expect(screen.getByText('Name0')).toBeInTheDocument();
    expect(screen.queryByText('Name8')).not.toBeInTheDocument();

    fireEvent.click(next);
    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
    expect(screen.getByText('Name8')).toBeInTheDocument();
    expect(prev).not.toBeDisabled();

    // go to last page
    fireEvent.click(next);
    expect(screen.getByText(/page 3 of 3/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    // back via Prev
    fireEvent.click(screen.getByRole('button', { name: 'Prev' }));
    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
  });

  it('respects a custom positive pageSize from config', () => {
    const rows = makeRows(5);
    render(
      <DataTableWidget widget={{ config: { pageSize: 2 } }} rows={rows} />
    );
    expect(screen.getByText(/page 1 of 3/i)).toBeInTheDocument();
    expect(screen.getByText('Name0')).toBeInTheDocument();
    expect(screen.getByText('Name1')).toBeInTheDocument();
    expect(screen.queryByText('Name2')).not.toBeInTheDocument();
  });

  it('falls back to default page size when config.pageSize is invalid (<=0)', () => {
    const rows = makeRows(9);
    render(
      <DataTableWidget widget={{ config: { pageSize: 0 } }} rows={rows} />
    );
    // 9 rows / 8 default -> 2 pages, pagination visible
    expect(screen.getByText(/page 1 of 2/i)).toBeInTheDocument();
  });

  it('does not render pagination when rows fit within a single page', () => {
    const rows = makeRows(3);
    render(<DataTableWidget widget={{ config: {} }} rows={rows} />);
    expect(screen.queryByText(/page \d+ of \d+/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prev' })).not.toBeInTheDocument();
  });

  it('clamps page when search reduces the result set (safePage adjustment)', () => {
    const rows = makeRows(20);
    render(
      <DataTableWidget
        widget={{ config: { searchable: true } }}
        rows={rows}
      />
    );
    // move to page 3
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/page 3 of 3/i)).toBeInTheDocument();

    // search resets page to 0 (onSearch sets page 0)
    fireEvent.change(screen.getByLabelText('Search table'), {
      target: { value: 'Name1' },
    });
    // Name1, Name10-Name19 = 11 matches -> 2 pages, back on page 1
    expect(screen.getByText(/page 1 of 2/i)).toBeInTheDocument();
  });

  it('sorts numerically vs string-naturally via compareValues', () => {
    const rows = [
      { val: '10' },
      { val: '2' },
      { val: '1' },
    ];
    render(
      <DataTableWidget
        widget={{ config: { sortable: true, columns: ['val'] } }}
        rows={rows}
      />
    );
    fireEvent.click(screen.getByText('val').closest('th'));
    const bodyRows = screen.getAllByRole('row').slice(1);
    const firstCell = within(bodyRows[0]).getAllByRole('cell')[0];
    // numeric comparison: 1 < 2 < 10
    expect(firstCell).toHaveTextContent('1');
  });
});
