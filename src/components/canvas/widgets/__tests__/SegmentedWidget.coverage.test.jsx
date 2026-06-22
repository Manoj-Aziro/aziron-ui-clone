import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import SegmentedWidget from '../SegmentedWidget';

describe('SegmentedWidget', () => {
  it('renders label from widget.title and option buttons from config.options', () => {
    render(
      <SegmentedWidget
        widget={{ title: 'Region', config: { options: ['East', 'West'] } }}
        rows={[]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );

    expect(screen.getByText('Region')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'East' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'West' })).toBeInTheDocument();
    // "All" button always rendered when there are options
    expect(screen.getByRole('button', { name: 'All' })).toBeInTheDocument();
  });

  it('falls back to config.label when widget.title is absent', () => {
    render(
      <SegmentedWidget
        widget={{ config: { label: 'My Filter', options: ['A'] } }}
        rows={[]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByText('My Filter')).toBeInTheDocument();
  });

  it('renders no label paragraph when neither title nor label provided', () => {
    const { container } = render(
      <SegmentedWidget
        widget={{ config: { options: ['A'] } }}
        rows={[]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    // No uppercase tracking label paragraph
    expect(container.querySelector('p.uppercase')).toBeNull();
  });

  it('derives options from distinct values of filterKey across rows (first-seen order, dropping nulls/dupes/non-objects)', () => {
    render(
      <SegmentedWidget
        widget={{ config: { filterKey: 'region' } }}
        rows={[
          { region: 'North' },
          { region: 'South' },
          { region: 'North' }, // duplicate
          { region: null }, // dropped
          { region: undefined }, // dropped
          null, // non-object dropped
          'not-an-object', // non-object dropped
          { region: 'East' },
        ]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'North' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'South' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'East' })).toBeInTheDocument();
    // Only one "North" despite duplicate row
    expect(screen.getAllByRole('button', { name: 'North' })).toHaveLength(1);
  });

  it('uses widget.data when rows is not an array', () => {
    render(
      <SegmentedWidget
        widget={{ config: { filterKey: 'cat' }, data: [{ cat: 'X' }, { cat: 'Y' }] }}
        rows={undefined}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'X' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Y' })).toBeInTheDocument();
  });

  it('uses the filterKey prop when config.filterKey is absent', () => {
    render(
      <SegmentedWidget
        widget={{ config: {} }}
        rows={[{ status: 'open' }, { status: 'closed' }]}
        selected={null}
        onSelectRegion={vi.fn()}
        filterKey="status"
      />
    );
    expect(screen.getByRole('button', { name: 'open' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'closed' })).toBeInTheDocument();
  });

  it("defaults to the 'region' key when no config.filterKey or filterKey prop given", () => {
    render(
      <SegmentedWidget
        widget={{ config: {} }}
        rows={[{ region: 'R1' }, { region: 'R2' }]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'R1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'R2' })).toBeInTheDocument();
  });

  it('handles missing widget.config (cfg defaults to {})', () => {
    render(
      <SegmentedWidget
        widget={{}}
        rows={[{ region: 'Z' }]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Z' })).toBeInTheDocument();
  });

  it('renders empty state when there are no options', () => {
    render(
      <SegmentedWidget
        widget={{ config: { options: [] } }}
        rows={[]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByText('No data')).toBeInTheDocument();
    // No option/All buttons in empty state
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('marks the active option with aria-pressed using String comparison', () => {
    render(
      <SegmentedWidget
        widget={{ config: { options: [1, 2, 3] } }}
        rows={[]}
        selected={'2'} // string vs numeric option -> String() comparison matches
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '1' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('calls onSelectRegion with the option value when an option is clicked', () => {
    const onSelectRegion = vi.fn();
    render(
      <SegmentedWidget
        widget={{ config: { options: ['East', 'West'] } }}
        rows={[]}
        selected={null}
        onSelectRegion={onSelectRegion}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'West' }));
    expect(onSelectRegion).toHaveBeenCalledWith('West');
  });

  it('does not throw when onSelectRegion is undefined and an option is clicked', () => {
    render(
      <SegmentedWidget
        widget={{ config: { options: ['A'] } }}
        rows={[]}
        selected={null}
        onSelectRegion={undefined}
      />
    );
    expect(() => fireEvent.click(screen.getByRole('button', { name: 'A' }))).not.toThrow();
  });

  it('disables the All button when there is no selection', () => {
    render(
      <SegmentedWidget
        widget={{ config: { options: ['A'] } }}
        rows={[]}
        selected={null}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'All' })).toBeDisabled();
  });

  it('treats empty-string selection as no selection (All disabled)', () => {
    render(
      <SegmentedWidget
        widget={{ config: { options: ['A'] } }}
        rows={[]}
        selected={''}
        onSelectRegion={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'All' })).toBeDisabled();
  });

  it('enables the All button when there is a selection and clicking it calls onSelectRegion with the selected value', () => {
    const onSelectRegion = vi.fn();
    render(
      <SegmentedWidget
        widget={{ config: { options: ['East', 'West'] } }}
        rows={[]}
        selected={'East'}
        onSelectRegion={onSelectRegion}
      />
    );
    const allBtn = screen.getByRole('button', { name: 'All' });
    expect(allBtn).toBeEnabled();
    fireEvent.click(allBtn);
    expect(onSelectRegion).toHaveBeenCalledWith('East');
  });
});
