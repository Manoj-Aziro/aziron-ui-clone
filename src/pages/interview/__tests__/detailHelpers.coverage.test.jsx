import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import {
  ActionButton,
  DetailShell,
  EmptyDetail,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  PillList,
  TextBlock,
  formatLabel,
  normalizeList,
  safeArray,
} from '@/pages/interview/detailHelpers';

const renderWithRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('detailHelpers — pure utils', () => {
  describe('normalizeList', () => {
    it('returns nested data.data when present', () => {
      const inner = [{ id: 1 }, { id: 2 }];
      expect(normalizeList({ data: { data: inner } })).toBe(inner);
    });

    it('falls back to data when data.data is absent', () => {
      const arr = [{ id: 5 }];
      expect(normalizeList({ data: arr })).toBe(arr);
    });

    it('returns empty array for null/undefined response', () => {
      expect(normalizeList(null)).toEqual([]);
      expect(normalizeList(undefined)).toEqual([]);
    });

    it('returns empty array when data is missing', () => {
      expect(normalizeList({})).toEqual([]);
    });
  });

  describe('formatLabel', () => {
    it('replaces underscores and capitalizes each word', () => {
      expect(formatLabel('hiring_manager_round')).toBe('Hiring Manager Round');
    });

    it('capitalizes a single lowercase word', () => {
      expect(formatLabel('active')).toBe('Active');
    });

    it('returns "Not Set" for falsy values', () => {
      expect(formatLabel('')).toBe('Not Set');
      expect(formatLabel(null)).toBe('Not Set');
      expect(formatLabel(undefined)).toBe('Not Set');
      expect(formatLabel(0)).toBe('Not Set');
    });

    it('stringifies non-string values', () => {
      expect(formatLabel(42)).toBe('42');
    });
  });

  describe('safeArray', () => {
    it('returns arrays unchanged', () => {
      const arr = ['a', 'b'];
      expect(safeArray(arr)).toBe(arr);
    });

    it('returns empty array for falsy values', () => {
      expect(safeArray(null)).toEqual([]);
      expect(safeArray(undefined)).toEqual([]);
      expect(safeArray('')).toEqual([]);
      expect(safeArray(0)).toEqual([]);
    });

    it('splits comma-separated strings, trims, and filters empties', () => {
      expect(safeArray('react, , node ,  ts ')).toEqual(['react', 'node', 'ts']);
    });

    it('returns empty array for non-array/non-string truthy values', () => {
      expect(safeArray({ a: 1 })).toEqual([]);
      expect(safeArray(123)).toEqual([]);
    });
  });
});

describe('detailHelpers — components', () => {
  it('DetailShell renders title, subtitle, back link, icon, actions, children', () => {
    const Icon = (props) => <svg data-testid="shell-icon" {...props} />;
    renderWithRouter(
      <DetailShell
        backTo="/interview/list"
        backLabel="Back to list"
        title="Candidate One"
        subtitle="Senior Engineer"
        icon={Icon}
        actions={<button type="button">Do thing</button>}
      >
        <div data-testid="shell-child">child content</div>
      </DetailShell>,
    );

    expect(screen.getByText('Candidate One')).toBeInTheDocument();
    expect(screen.getByText('Senior Engineer')).toBeInTheDocument();
    expect(screen.getByTestId('shell-icon')).toBeInTheDocument();
    expect(screen.getByText('Do thing')).toBeInTheDocument();
    expect(screen.getByTestId('shell-child')).toBeInTheDocument();

    const link = screen.getByRole('link', { name: /Back to list/i });
    expect(link).toHaveAttribute('href', '/interview/list');
  });

  it('DetailShell omits icon, subtitle and actions when not provided', () => {
    renderWithRouter(
      <DetailShell backTo="/x" backLabel="Back" title="No Extras">
        <span>body</span>
      </DetailShell>,
    );

    expect(screen.getByText('No Extras')).toBeInTheDocument();
    expect(screen.queryByTestId('shell-icon')).not.toBeInTheDocument();
    // subtitle absent
    expect(screen.queryByText('Senior Engineer')).not.toBeInTheDocument();
  });

  it('LoadingDetail renders the default number of skeleton placeholders', () => {
    const { container } = render(<LoadingDetail />);
    // default 6 grid skeletons + 1 header skeleton = 7 skeleton elements
    const skeletons = container.querySelectorAll('.animate-pulse, [class*="h-32"], [class*="h-8"]');
    expect(skeletons.length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.grid > *').length).toBe(6);
  });

  it('LoadingDetail respects a custom rows count', () => {
    const { container } = render(<LoadingDetail rows={3} />);
    expect(container.querySelectorAll('.grid > *').length).toBe(3);
  });

  it('EmptyDetail uses default title and message', () => {
    render(<EmptyDetail />);
    expect(screen.getByText('Not found')).toBeInTheDocument();
    expect(screen.getByText('The requested record could not be loaded.')).toBeInTheDocument();
  });

  it('EmptyDetail accepts custom title and message', () => {
    render(<EmptyDetail title="Gone" message="It vanished." />);
    expect(screen.getByText('Gone')).toBeInTheDocument();
    expect(screen.getByText('It vanished.')).toBeInTheDocument();
  });

  it('InfoGrid renders item labels and values, with dash for falsy values', () => {
    render(
      <InfoGrid
        items={[
          { label: 'Name', value: 'Alice' },
          { label: 'Email', value: '' },
        ]}
      />,
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('PillList renders badges for items with a count', () => {
    render(<PillList title="Skills" items={['React', 'Node']} />);
    expect(screen.getByText('Skills')).toBeInTheDocument();
    expect(screen.getByText('2 items')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('Node')).toBeInTheDocument();
  });

  it('PillList shows the empty message when there are no items', () => {
    render(<PillList title="Tags" items={[]} />);
    expect(screen.getByText('0 items')).toBeInTheDocument();
    expect(screen.getByText('None captured.')).toBeInTheDocument();
  });

  it('PillList supports a custom empty message and string input', () => {
    render(<PillList title="Tags" items="" empty="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  it('PillList splits comma-separated string items into badges', () => {
    render(<PillList title="CSV" items="a, b, c" />);
    expect(screen.getByText('3 items')).toBeInTheDocument();
    expect(screen.getByText('a')).toBeInTheDocument();
    expect(screen.getByText('c')).toBeInTheDocument();
  });

  it('TextBlock renders the value in a pre block with description', () => {
    render(<TextBlock title="Notes" description="Interview notes" value="Hello world" />);
    expect(screen.getByText('Notes')).toBeInTheDocument();
    expect(screen.getByText('Interview notes')).toBeInTheDocument();
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  it('TextBlock shows empty fallback when value is missing and no description', () => {
    render(<TextBlock title="Notes" value="" />);
    expect(screen.getByText('No text available.')).toBeInTheDocument();
    expect(screen.queryByText('Interview notes')).not.toBeInTheDocument();
  });

  it('TextBlock honors a custom empty message', () => {
    render(<TextBlock title="Notes" value={null} empty="Nada" />);
    expect(screen.getByText('Nada')).toBeInTheDocument();
  });

  it('JsonBlock stringifies the provided value', () => {
    const { container } = render(<JsonBlock title="Raw" value={{ a: 1, b: 'two' }} />);
    expect(screen.getByText('Raw')).toBeInTheDocument();
    const pre = container.querySelector('pre');
    expect(pre.textContent).toContain('"a": 1');
    expect(pre.textContent).toContain('"b": "two"');
  });

  it('JsonBlock falls back to an empty object when value is missing', () => {
    const { container } = render(<JsonBlock title="Raw" value={null} />);
    expect(container.querySelector('pre').textContent.trim()).toBe('{}');
  });

  it('ActionButton renders children and an icon when not loading', () => {
    const Icon = (props) => <svg data-testid="action-icon" {...props} />;
    render(<ActionButton icon={Icon}>Save</ActionButton>);
    expect(screen.getByRole('button', { name: /Save/i })).toBeEnabled();
    expect(screen.getByTestId('action-icon')).toBeInTheDocument();
  });

  it('ActionButton shows a spinner and is disabled while loading', () => {
    const Icon = (props) => <svg data-testid="action-icon" {...props} />;
    const { container } = render(
      <ActionButton loading icon={Icon}>
        Saving
      </ActionButton>,
    );
    const button = screen.getByRole('button', { name: /Saving/i });
    expect(button).toBeDisabled();
    expect(screen.queryByTestId('action-icon')).not.toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('ActionButton renders no icon when neither icon nor loading is given', () => {
    const { container } = render(<ActionButton>Plain</ActionButton>);
    expect(screen.getByRole('button', { name: /Plain/i })).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).not.toBeInTheDocument();
  });

  it('ActionButton stays disabled when disabled prop is passed but not loading', () => {
    render(<ActionButton disabled>Off</ActionButton>);
    expect(screen.getByRole('button', { name: /Off/i })).toBeDisabled();
  });

  it('ActionButton forwards arbitrary props like onClick', () => {
    const onClick = vi.fn();
    render(<ActionButton onClick={onClick}>Click</ActionButton>);
    screen.getByRole('button', { name: /Click/i }).click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
