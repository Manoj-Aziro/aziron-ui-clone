import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CsvPreview from '../CsvPreview';
import ExcelPreview from '../ExcelPreview';

const mocks = vi.hoisted(() => ({
  xlsxRead: vi.fn(),
  sheetToJson: vi.fn(),
}));

vi.mock('xlsx', () => ({
  read: (...args) => mocks.xlsxRead(...args),
  utils: {
    sheet_to_json: (...args) => mocks.sheetToJson(...args),
  },
}));

describe('persisted file previews', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.xlsxRead.mockReturnValue({
      SheetNames: ['Sheet1'],
      Sheets: { Sheet1: {} },
    });
    mocks.sheetToJson.mockReturnValue([
      ['Name', 'Value', 'Status'],
      ['Alpha', 10, 'Open'],
    ]);
  });

  it('renders a CSV thumbnail from persisted base64 data without a File object', async () => {
    render(
      <CsvPreview
        fileObj={{
          name: 'report.csv',
          type: 'text/csv',
          data: 'data:text/csv;base64,TmFtZSxWYWx1ZQpBbHBoYSwxMA==',
        }}
      />
    );

    expect(await screen.findByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Value')).toBeInTheDocument();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
  });

  it('renders an Excel thumbnail from persisted base64 data without a File object', async () => {
    render(
      <ExcelPreview
        fileObj={{
          name: 'report.xlsx',
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          data: 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,AAE=',
        }}
      />
    );

    await waitFor(() => {
      expect(mocks.xlsxRead).toHaveBeenCalledWith(expect.any(Uint8Array), { type: 'array' });
    });
    expect(await screen.findByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Value')).toBeInTheDocument();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
  });
});
