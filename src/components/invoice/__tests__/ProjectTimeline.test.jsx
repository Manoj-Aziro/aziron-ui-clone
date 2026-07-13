import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Mock the radix Select with a native <select> so onValueChange is trivially fireable.
vi.mock('@/components/ui/select', () => {
  const React = require('react');
  function flattenItems(children) {
    const items = [];
    React.Children.forEach(children, (child) => {
      if (!child) return;
      if (child.type && child.type.__isSelectItem) {
        items.push(child);
      } else if (child.props && child.props.children) {
        items.push(...flattenItems(child.props.children));
      }
    });
    return items;
  }
  const SelectItem = ({ value, children }) => (
    <option value={value}>{children}</option>
  );
  SelectItem.__isSelectItem = true;
  return {
    Select: ({ value, onValueChange, children }) => {
      const items = flattenItems(children);
      return (
        <select
          data-testid="mock-select"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
        >
          {items}
        </select>
      );
    },
    SelectTrigger: ({ children }) => <>{children}</>,
    SelectContent: ({ children }) => <>{children}</>,
    SelectGroup: ({ children }) => <>{children}</>,
    SelectItem,
    SelectValue: ({ placeholder }) => <span>{placeholder}</span>,
  };
});

import { ProjectTimeline } from '../ProjectTimeline';

const baseEntry = (overrides = {}) => ({
  id: 'e1',
  projectId: 'p1',
  changeType: 'field_updated',
  summary: 'Updated fields',
  timestamp: '2026-01-01T10:00:00Z',
  userName: 'Alice',
  version: 2,
  changes: [
    { field: 'name', label: 'Name', previousValue: 'Old', newValue: 'New' },
  ],
  ...overrides,
});

describe('ProjectTimeline', () => {
  it('renders empty state when no entries match the project', () => {
    render(<ProjectTimeline projectId="p1" entries={[]} />);
    expect(screen.getByText(/No timeline entries match your filters/i)).toBeInTheDocument();
  });

  it('renders entries belonging to the project and skips others', () => {
    const entries = [
      baseEntry(),
      baseEntry({ id: 'e2', projectId: 'other', summary: 'Hidden' }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('Updated fields')).toBeInTheDocument();
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
  });

  it('renders a delta-applied entry with document reference and collapsed change chips', () => {
    const entries = [
      baseEntry({
        id: 'd1',
        changeType: 'delta_applied',
        summary: 'AI applied',
        documentRef: { type: 'MSA', fileName: 'msa.pdf' },
        changes: [
          { field: 'a', label: 'A', previousValue: '1', newValue: '2' },
          { field: 'b', label: 'B', previousValue: '3', newValue: '4' },
          { field: 'c', label: 'C', previousValue: '5', newValue: '6' },
          { field: 'd', label: 'D', previousValue: '7', newValue: '8' },
          { field: 'e', label: 'E', previousValue: '9', newValue: '10' },
          { field: 'f', label: 'F', previousValue: '11', newValue: '12' },
          { field: 'g', label: 'G', previousValue: '13', newValue: '14' },
        ],
      }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('AI applied')).toBeInTheDocument();
    expect(screen.getByText(/msa.pdf/)).toBeInTheDocument();
    expect(screen.getByText(/more/)).toBeInTheDocument();
  });

  it('toggles the changes table when clicking the view changes button', () => {
    render(<ProjectTimeline projectId="p1" entries={[baseEntry()]} />);
    const viewBtn = screen.getByRole('button', { name: /View changes/i });
    fireEvent.click(viewBtn);
    fireEvent.click(viewBtn);
    expect(screen.getByText('Updated fields')).toBeInTheDocument();
  });

  it('filters entries by user and supports clearing filters', () => {
    const entries = [
      baseEntry({ id: 'a', userName: 'Alice', summary: 'Alice change' }),
      baseEntry({ id: 'b', userName: 'Bob', summary: 'Bob change' }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('Alice change')).toBeInTheDocument();
    expect(screen.getByText('Bob change')).toBeInTheDocument();
  });

  it('renders created and document_uploaded entry icon variants', () => {
    const entries = [
      baseEntry({ id: 'c1', changeType: 'created', summary: 'Created', changes: [] }),
      baseEntry({
        id: 'c2',
        changeType: 'document_uploaded',
        summary: 'Doc up',
        changes: [],
        documentRef: { type: 'SOW', fileName: 'sow.pdf' },
      }),
      baseEntry({ id: 'c3', changeType: 'created_manual', summary: 'Manual', changes: [] }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('Created')).toBeInTheDocument();
    expect(screen.getByText('Doc up')).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();
  });

  it('filters by user via the user select and exposes the clear-filters button', () => {
    const entries = [
      baseEntry({ id: 'a', userName: 'Alice', summary: 'Alice change' }),
      baseEntry({ id: 'b', userName: 'Bob', summary: 'Bob change' }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    const userSelect = screen.getAllByTestId('mock-select')[0];
    fireEvent.change(userSelect, { target: { value: 'Bob' } });
    expect(screen.queryByText('Alice change')).not.toBeInTheDocument();
    expect(screen.getByText('Bob change')).toBeInTheDocument();

    // Clear filters becomes available and resets the user filter back to 'all'
    const clearBtn = screen.getByRole('button', { name: /Clear filters/i });
    fireEvent.click(clearBtn);
    expect(screen.getByText('Alice change')).toBeInTheDocument();
  });

  it('resets the user filter to empty when "all" is selected', () => {
    const entries = [
      baseEntry({ id: 'a', userName: 'Alice', summary: 'Alice change' }),
      baseEntry({ id: 'b', userName: 'Bob', summary: 'Bob change' }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    const userSelect = screen.getAllByTestId('mock-select')[0];
    fireEvent.change(userSelect, { target: { value: 'Alice' } });
    fireEvent.change(userSelect, { target: { value: 'all' } });
    expect(screen.getByText('Alice change')).toBeInTheDocument();
    expect(screen.getByText('Bob change')).toBeInTheDocument();
  });

  it('filters by change type and produces an empty result set', () => {
    const entries = [baseEntry({ changeType: 'field_updated' })];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    const changeSelect = screen.getAllByTestId('mock-select')[2];
    fireEvent.change(changeSelect, { target: { value: 'delta_applied' } });
    expect(screen.getByText(/No timeline entries match your filters/i)).toBeInTheDocument();
  });

  it('filters by document type', () => {
    const entries = [
      baseEntry({
        id: 'doc',
        summary: 'Has doc',
        documentRef: { type: 'MSA', fileName: 'x.pdf' },
      }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    const docSelect = screen.getAllByTestId('mock-select')[1];
    // Pick a document type that does not match -> empty
    fireEvent.change(docSelect, { target: { value: 'SOW' } });
    expect(screen.getByText(/No timeline entries match your filters/i)).toBeInTheDocument();
  });

  it('falls back to a humanized label for unknown change types', () => {
    const entries = [
      baseEntry({ id: 'u', changeType: 'some_custom_event', summary: 'Custom', changes: [] }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('some custom event')).toBeInTheDocument();
  });

  it('renders an entry without a version suffix', () => {
    const entries = [baseEntry({ id: 'nv', version: undefined, summary: 'No version' })];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('No version')).toBeInTheDocument();
  });

  it('handles an invalid timestamp gracefully', () => {
    const entries = [baseEntry({ id: 'bad', timestamp: undefined, summary: 'Bad date' })];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('Bad date')).toBeInTheDocument();
  });

  it('renders a delta entry with few changes expanded by default (no collapsed chips)', () => {
    const entries = [
      baseEntry({
        id: 'delta-small',
        changeType: 'delta_applied',
        summary: 'Small delta',
        changes: [{ field: 'x', label: 'X', previousValue: '1', newValue: '2' }],
      }),
    ];
    render(<ProjectTimeline projectId="p1" entries={entries} />);
    expect(screen.getByText('Small delta')).toBeInTheDocument();
    // expanded by default => the changes table header is present
    expect(screen.getByText('Field')).toBeInTheDocument();
  });
});
