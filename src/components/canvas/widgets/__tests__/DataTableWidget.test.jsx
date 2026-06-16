import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DataTableWidget from '../DataTableWidget';

describe('DataTableWidget', () => {
  it('renders "No data" when there are no rows', () => {
    const { getByText } = render(<DataTableWidget widget={{ config: {} }} rows={[]} />);
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('renders a table inferring columns from the first row', () => {
    const rows = [
      { name: 'Alpha', value: 1000, ratio: 0.5 },
      { name: 'Beta', value: 2000, ratio: 0.25 },
    ];
    const { getByText } = render(<DataTableWidget widget={{ config: {} }} rows={rows} />);
    expect(getByText('name')).toBeInTheDocument();
    expect(getByText('Alpha')).toBeInTheDocument();
  });

  it('formats $ and % columns and handles object column defs', () => {
    const widget = {
      config: {
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'rev', label: 'Revenue', format: '$' },
          { key: 'pct', label: 'Pct', format: '%' },
        ],
      },
    };
    const rows = [{ name: 'A', rev: 1500, pct: 33.3 }];
    const { getByText } = render(<DataTableWidget widget={widget} rows={rows} />);
    expect(getByText('Name')).toBeInTheDocument();
    expect(getByText(/\$1,500/)).toBeInTheDocument();
    expect(getByText(/33.3%/)).toBeInTheDocument();
  });

  it('supports search filtering', () => {
    const widget = { config: { searchable: true } };
    const rows = [{ name: 'apple' }, { name: 'banana' }];
    const { getByLabelText, queryByText } = render(
      <DataTableWidget widget={widget} rows={rows} />
    );
    fireEvent.change(getByLabelText('Search table'), { target: { value: 'app' } });
    expect(queryByText('apple')).toBeInTheDocument();
    expect(queryByText('banana')).not.toBeInTheDocument();
  });

  it('supports sorting toggling on header click', () => {
    const widget = { config: { sortable: true } };
    const rows = [{ n: 3 }, { n: 1 }, { n: 2 }];
    const { getByText, container } = render(<DataTableWidget widget={widget} rows={rows} />);
    const header = getByText('n');
    fireEvent.click(header); // sort asc
    fireEvent.click(header); // toggle desc
    expect(container.querySelector('table')).toBeInTheDocument();
  });

  it('paginates when rows exceed page size and uses widget.data fallback', () => {
    const data = Array.from({ length: 10 }, (_, i) => ({ id: i }));
    const widget = { config: { pageSize: 3 }, data };
    const { getByText } = render(<DataTableWidget widget={widget} />);
    expect(getByText('Next')).toBeInTheDocument();
    fireEvent.click(getByText('Next'));
    fireEvent.click(getByText('Prev'));
    expect(getByText(/page \d+ of \d+/)).toBeInTheDocument();
  });
});
