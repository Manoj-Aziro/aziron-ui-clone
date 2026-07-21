import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const generateCsv = vi.fn(() => 'csv-data');
const downloadCsv = vi.fn();
const downloadExcel = vi.fn();

vi.mock('@/utils/csvHelper', () => ({
  generateCsv: (...args) => generateCsv(...args),
  downloadCsv: (...args) => downloadCsv(...args),
  downloadExcel: (...args) => downloadExcel(...args),
}));

import CsvExportButton from '../CSVExportButton';

const ROWS = [{ a: 1, b: 2 }];
const HEADER_MAP = { a: 'A', b: 'B' };

describe('CsvExportButton', () => {
  it('renders the export button', () => {
    render(<CsvExportButton data={ROWS} />);
    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Excel/i })).toBeInTheDocument();
  });

  it('generates and downloads CSV on click with provided props', () => {
    render(<CsvExportButton data={ROWS} filename="out.csv" headerMap={HEADER_MAP} />);
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
    expect(generateCsv).toHaveBeenCalledWith(ROWS, HEADER_MAP);
    expect(downloadCsv).toHaveBeenCalledWith('csv-data', 'out.csv');
  });

  it('downloads Excel on click with provided props', () => {
    render(
      <CsvExportButton
        data={ROWS}
        filename="out.csv"
        headerMap={HEADER_MAP}
        currency="INR"
        excelOptions={{ currencyColumns: ['A'] }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Export Excel/i }));
    expect(downloadExcel).toHaveBeenCalledWith(ROWS, 'out.csv', {
      headerMap: HEADER_MAP,
      currency: 'INR',
      currencyColumns: ['A'],
    });
  });

  it('uses defaults when no props passed', () => {
    render(<CsvExportButton />);
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
    expect(generateCsv).toHaveBeenCalledWith([], {});
    expect(downloadCsv).toHaveBeenCalledWith('csv-data', 'data.csv');
  });
});
