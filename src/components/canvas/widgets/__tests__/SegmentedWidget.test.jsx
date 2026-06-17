import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SegmentedWidget from '../SegmentedWidget';

describe('SegmentedWidget', () => {
  it('renders "No data" when no options are derivable', () => {
    const { getByText } = render(
      <SegmentedWidget widget={{ config: {} }} rows={[]} selected={null} />
    );
    expect(getByText('No data')).toBeInTheDocument();
  });

  it('derives options from distinct row values and renders a label', () => {
    const rows = [
      { region: 'NA' },
      { region: 'EU' },
      { region: 'NA' },
      null,
      { region: null },
    ];
    const widget = { title: 'Region', config: { filterKey: 'region' } };
    const { getByText, getAllByRole } = render(
      <SegmentedWidget widget={widget} rows={rows} selected={null} />
    );
    expect(getByText('Region')).toBeInTheDocument();
    // NA, EU, plus the "All" button
    const buttons = getAllByRole('button');
    expect(buttons.length).toBe(3);
  });

  it('uses configured options and fires onSelectRegion on click', () => {
    const onSelectRegion = vi.fn();
    const widget = { config: { options: ['X', 'Y'] } };
    const { getByText } = render(
      <SegmentedWidget
        widget={widget}
        rows={[]}
        selected="X"
        onSelectRegion={onSelectRegion}
        filterKey="region"
      />
    );
    fireEvent.click(getByText('Y'));
    expect(onSelectRegion).toHaveBeenCalledWith('Y');
  });

  it('enables the All button when there is a selection and fires it', () => {
    const onSelectRegion = vi.fn();
    const widget = { config: { options: ['X', 'Y'] } };
    const { getByText } = render(
      <SegmentedWidget
        widget={widget}
        rows={[]}
        selected="X"
        onSelectRegion={onSelectRegion}
      />
    );
    fireEvent.click(getByText('All'));
    expect(onSelectRegion).toHaveBeenCalledWith('X');
  });

  it('falls back to widget.data when rows not provided', () => {
    const widget = { config: { filterKey: 'r' }, data: [{ r: 'one' }, { r: 'two' }] };
    const { getByText } = render(<SegmentedWidget widget={widget} selected={null} />);
    expect(getByText('one')).toBeInTheDocument();
    expect(getByText('two')).toBeInTheDocument();
  });
});
