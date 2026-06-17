import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stub lucide-react icons to tiny svgs identified by name.
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <svg data-testid={`icon-${name}`} {...props} />;
  return {
    ChevronDown: make('ChevronDown'),
    ChevronRight: make('ChevronRight'),
    Filter: make('Filter'),
    FileText: make('FileText'),
    Pencil: make('Pencil'),
    Sparkles: make('Sparkles'),
    UserRound: make('UserRound'),
    FilePlus: make('FilePlus'),
    Database: make('Database'),
  };
});

// Replace the Popover-based Select with a flat, always-rendered stub so that
// SelectItem clicks reliably drive onValueChange in jsdom.
vi.mock('@/components/ui/select', () => {
  const Ctx = require('react').createContext({ onValueChange: () => {} });
  const Select = ({ value, onValueChange, children }) => (
    <Ctx.Provider value={{ value, onValueChange }}>
      <div data-testid="select" data-value={String(value)}>
        {children}
      </div>
    </Ctx.Provider>
  );
  const SelectTrigger = ({ children, className }) => (
    <div data-testid="select-trigger" className={className}>
      {children}
    </div>
  );
  const SelectValue = ({ placeholder }) => (
    <span data-testid="select-value">{placeholder ?? ''}</span>
  );
  const SelectContent = ({ children }) => <div data-testid="select-content">{children}</div>;
  const SelectGroup = ({ children }) => <div>{children}</div>;
  const SelectItem = ({ value, children }) => {
    const ctx = require('react').useContext(Ctx);
    return (
      <button
        type="button"
        data-testid={`select-item-${value}`}
        onClick={() => ctx.onValueChange?.(value)}
      >
        {children}
      </button>
    );
  };
  return { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem };
});

import { ProjectTimeline } from '../ProjectTimeline';

const PROJECT = 'proj-1';

function makeEntries(overrides = []) {
  const base = [
    {
      id: 'e-created',
      projectId: PROJECT,
      changeType: 'created',
      summary: 'Project created by AI',
      timestamp: '2026-01-02T10:30:00Z',
      userName: 'Alice',
      version: 1,
      changes: [],
    },
    {
      id: 'e-created-manual',
      projectId: PROJECT,
      changeType: 'created_manual',
      summary: 'Project created manually',
      timestamp: '2026-01-03T11:00:00Z',
      userName: 'Bob',
      changes: [],
    },
    {
      id: 'e-doc',
      projectId: PROJECT,
      changeType: 'document_uploaded',
      summary: 'Document uploaded',
      timestamp: '2026-01-04T12:00:00Z',
      userName: 'Alice',
      documentRef: { type: 'PO', fileName: 'po-123.pdf' },
      changes: [],
    },
    {
      id: 'e-field',
      projectId: PROJECT,
      changeType: 'field_updated',
      summary: 'Fields edited',
      timestamp: '2026-01-05T13:00:00Z',
      userName: 'Carol',
      version: 2,
      changes: [
        { field: 'name', label: 'Name', previousValue: 'Old', newValue: 'New' },
        { field: 'amount', label: 'Amount', previousValue: '1', newValue: '2' },
      ],
    },
  ];
  return [...base, ...overrides];
}

describe('ProjectTimeline', () => {
  it('renders all entries for the project with summaries, badges and icons', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);

    expect(screen.getByText('Project created by AI')).toBeInTheDocument();
    expect(screen.getByText('Project created manually')).toBeInTheDocument();
    expect(screen.getByText('Document uploaded')).toBeInTheDocument();
    expect(screen.getByText('Fields edited')).toBeInTheDocument();

    // changeTypeLabel map values
    expect(screen.getByText('AI created')).toBeInTheDocument();
    expect(screen.getByText('Manual create')).toBeInTheDocument();
    expect(screen.getByText('Doc uploaded')).toBeInTheDocument();
    expect(screen.getByText('Fields updated')).toBeInTheDocument();

    // EntryIcon branches: created -> Sparkles, created_manual -> UserRound,
    // document_uploaded -> FilePlus, field_updated -> Pencil
    expect(screen.getAllByTestId('icon-Sparkles').length).toBeGreaterThan(0);
    expect(screen.getByTestId('icon-UserRound')).toBeInTheDocument();
    expect(screen.getByTestId('icon-FilePlus')).toBeInTheDocument();
    expect(screen.getByTestId('icon-Pencil')).toBeInTheDocument();
  });

  it('formats the timestamp and shows version + userName meta line', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    // created entry has version 1 and user Alice
    const created = screen.getByText('Project created by AI').closest('li');
    expect(within(created).getByText(/Alice/)).toBeInTheDocument();
    expect(within(created).getByText(/· v1/)).toBeInTheDocument();
    // formatted date (en-GB style includes month short + year)
    expect(within(created).getByText(/2026/)).toBeInTheDocument();
  });

  it('renders documentRef block for document_uploaded entries', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    const doc = screen.getByText('Document uploaded').closest('li');
    expect(within(doc).getByText('PO')).toBeInTheDocument();
    expect(within(doc).getByText(/po-123\.pdf/)).toBeInTheDocument();
  });

  it('auto-expands entries with 1..6 changes and shows the change table', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    const field = screen.getByText('Fields edited').closest('li');
    // table headers present because auto-expanded
    expect(within(field).getByText('Field')).toBeInTheDocument();
    expect(within(field).getByText('Previous')).toBeInTheDocument();
    expect(within(field).getByText('Updated')).toBeInTheDocument();
    // change rows
    expect(within(field).getByText('Name')).toBeInTheDocument();
    expect(within(field).getByText('Old')).toBeInTheDocument();
    expect(within(field).getByText('New')).toBeInTheDocument();
    // toggle button reflects expanded state
    expect(within(field).getByRole('button', { name: /View changes \(2\)/ })).toBeInTheDocument();
    expect(within(field).getByTestId('icon-ChevronDown')).toBeInTheDocument();
  });

  it('toggles a change table closed and open via the View changes button', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    const field = screen.getByText('Fields edited').closest('li');
    const toggle = within(field).getByRole('button', { name: /View changes/ });

    // initially expanded -> collapse
    fireEvent.click(toggle);
    expect(within(field).queryByText('Field')).not.toBeInTheDocument();
    expect(within(field).getByTestId('icon-ChevronRight')).toBeInTheDocument();

    // expand again
    fireEvent.click(within(field).getByRole('button', { name: /View changes/ }));
    expect(within(field).getByText('Field')).toBeInTheDocument();
  });

  it('shows the View project details button when an entry has changes', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    const field = screen.getByText('Fields edited').closest('li');
    expect(
      within(field).getByRole('button', { name: /View project details/ })
    ).toBeInTheDocument();
    expect(within(field).getByTestId('icon-Database')).toBeInTheDocument();
  });

  it('renders delta collapsed preview badges with slice(0,4) and "+N more"', () => {
    const deltaChanges = Array.from({ length: 7 }, (_, i) => ({
      field: `f${i}`,
      label: `Label${i}`,
      previousValue: `p${i}`,
      newValue: `n${i}`,
    }));
    const entries = [
      {
        id: 'e-delta',
        projectId: PROJECT,
        changeType: 'delta_applied',
        summary: 'AI delta',
        timestamp: '2026-01-06T09:00:00Z',
        userName: 'Dave',
        changes: deltaChanges,
      },
    ];
    render(<ProjectTimeline projectId={PROJECT} entries={entries} />);

    // 7 changes -> not auto-expanded (>6), delta+collapsed shows preview
    const delta = screen.getByText('AI delta').closest('li');
    expect(within(delta).getByText('AI updates applied')).toBeInTheDocument();
    // preview shows first 4 change badges
    expect(within(delta).getByText(/Label0: p0 → n0/)).toBeInTheDocument();
    expect(within(delta).getByText(/Label3: p3 → n3/)).toBeInTheDocument();
    // 5th not shown in preview
    expect(within(delta).queryByText(/Label4: p4 → n4/)).not.toBeInTheDocument();
    // "+3 more"
    expect(within(delta).getByText('+3 more')).toBeInTheDocument();
    // delta toggle label differs
    expect(
      within(delta).getByRole('button', { name: /View accepted changes \(7\)/ })
    ).toBeInTheDocument();
  });

  it('delta with <=4 changes shows preview badges but no "+N more"', () => {
    const entries = [
      {
        id: 'e-delta2',
        projectId: PROJECT,
        changeType: 'delta_applied',
        summary: 'Small delta',
        timestamp: '2026-01-06T09:00:00Z',
        userName: 'Eve',
        changes: [
          { field: 'a', label: 'A', previousValue: '1', newValue: '2' },
          { field: 'b', label: 'B', previousValue: '3', newValue: '4' },
        ],
      },
    ];
    render(<ProjectTimeline projectId={PROJECT} entries={entries} />);
    const delta = screen.getByText('Small delta').closest('li');
    // 2 changes -> auto-expanded, so no collapsed preview; instead table visible
    expect(within(delta).getByText('Field')).toBeInTheDocument();
    expect(within(delta).queryByText(/more/)).not.toBeInTheDocument();
    // collapse it to reveal delta preview branch
    fireEvent.click(within(delta).getByRole('button', { name: /View accepted changes/ }));
    expect(within(delta).getByText(/A: 1 → 2/)).toBeInTheDocument();
    expect(within(delta).queryByText(/more/)).not.toBeInTheDocument();
  });

  it('renders default icon (FileText) and humanized label for unknown change type', () => {
    const entries = [
      {
        id: 'e-unknown',
        projectId: PROJECT,
        changeType: 'weird_custom_type',
        summary: 'Unknown thing',
        timestamp: '2026-01-07T09:00:00Z',
        userName: 'Zara',
        changes: [],
      },
    ];
    render(<ProjectTimeline projectId={PROJECT} entries={entries} />);
    // changeTypeLabel fallback: replace underscores
    expect(screen.getByText('weird custom type')).toBeInTheDocument();
    // default icon FileText
    expect(screen.getAllByTestId('icon-FileText').length).toBeGreaterThan(0);
  });

  it('handles nullish changeType label fallback without crashing', () => {
    const entries = [
      {
        id: 'e-null',
        projectId: PROJECT,
        changeType: undefined,
        summary: 'No type',
        timestamp: '2026-01-08T09:00:00Z',
        userName: 'Nina',
        changes: [],
      },
    ];
    render(<ProjectTimeline projectId={PROJECT} entries={entries} />);
    expect(screen.getByText('No type')).toBeInTheDocument();
  });

  it('excludes entries from other projects', () => {
    const entries = [
      ...makeEntries(),
      {
        id: 'other',
        projectId: 'proj-2',
        changeType: 'field_updated',
        summary: 'Other project entry',
        timestamp: '2026-01-09T09:00:00Z',
        userName: 'Outsider',
        changes: [],
      },
    ];
    render(<ProjectTimeline projectId={PROJECT} entries={entries} />);
    expect(screen.queryByText('Other project entry')).not.toBeInTheDocument();
  });

  it('shows empty state when no entries match', () => {
    render(<ProjectTimeline projectId="nope" entries={makeEntries()} />);
    expect(
      screen.getByText('No timeline entries match your filters.')
    ).toBeInTheDocument();
  });

  it('filters by user and shows / clears active filters', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);

    // No clear button initially
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    // Pick user Carol (only the field_updated entry)
    fireEvent.click(screen.getByTestId('select-item-Carol'));
    expect(screen.getByText('Fields edited')).toBeInTheDocument();
    expect(screen.queryByText('Project created by AI')).not.toBeInTheDocument();
    expect(screen.queryByText('Document uploaded')).not.toBeInTheDocument();

    // Clear filters now visible
    const clear = screen.getByRole('button', { name: 'Clear filters' });
    fireEvent.click(clear);
    expect(screen.getByText('Project created by AI')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('resets user filter to empty when selecting the "all" option', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    // Set then reset to all
    fireEvent.click(screen.getByTestId('select-item-Alice'));
    expect(screen.queryByText('Fields edited')).not.toBeInTheDocument();
    // The user select "all" item
    fireEvent.click(screen.getAllByTestId('select-item-all')[0]);
    expect(screen.getByText('Fields edited')).toBeInTheDocument();
  });

  it('filters by document type', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    // Select PO doc type -> only the document_uploaded with type PO remains
    fireEvent.click(screen.getByTestId('select-item-PO'));
    expect(screen.getByText('Document uploaded')).toBeInTheDocument();
    expect(screen.queryByText('Project created by AI')).not.toBeInTheDocument();
    expect(screen.queryByText('Fields edited')).not.toBeInTheDocument();
  });

  it('filters by change type', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    fireEvent.click(screen.getByTestId('select-item-field_updated'));
    expect(screen.getByText('Fields edited')).toBeInTheDocument();
    expect(screen.queryByText('Project created by AI')).not.toBeInTheDocument();
  });

  it('renders sorted unique users in the user select', () => {
    render(<ProjectTimeline projectId={PROJECT} entries={makeEntries()} />);
    // Users from entries: Alice (x2), Bob, Carol -> unique sorted
    expect(screen.getByTestId('select-item-Alice')).toBeInTheDocument();
    expect(screen.getByTestId('select-item-Bob')).toBeInTheDocument();
    expect(screen.getByTestId('select-item-Carol')).toBeInTheDocument();
    // only one Alice item even though appears twice in entries
    expect(screen.getAllByTestId('select-item-Alice')).toHaveLength(1);
  });
});

describe('ProjectTimeline highlighted entry and date error handling', () => {
  let scrollSpy;
  beforeEach(() => {
    scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to raw value when date formatting throws', () => {
    // Force toLocaleString to throw so formatTimelineDate hits the catch branch.
    const spy = vi
      .spyOn(Date.prototype, 'toLocaleString')
      .mockImplementation(() => {
        throw new Error('boom');
      });
    const entries = [
      {
        id: 'e-bad-date',
        projectId: PROJECT,
        changeType: 'created',
        summary: 'Bad date entry',
        timestamp: 'RAW_TIMESTAMP',
        userName: 'Alice',
        changes: [],
      },
    ];
    render(<ProjectTimeline projectId={PROJECT} entries={entries} />);
    expect(screen.getByText(/RAW_TIMESTAMP/)).toBeInTheDocument();
    spy.mockRestore();
  });
});
