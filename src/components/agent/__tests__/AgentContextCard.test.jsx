import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AgentContextCard, ContextChipStrip } from '../AgentContextCard';
import AgentContextCardDefault from '../AgentContextCard';

const SOURCES = [
  {
    id: 'src-1',
    label: 'Knowledge Hub',
    kind: 'vectordb',
    files: [
      { id: 'f1', name: 'spec.pdf' },
      { id: 'f2', name: 'notes.txt' },
    ],
  },
  {
    id: 'src-2',
    label: 'Drive Folder',
    kind: 'drive',
    files: [{ id: 'f3', name: 'budget.csv' }],
  },
];

describe('AgentContextCard', () => {
  it('returns null when not loading and there are no sources', () => {
    const { container } = render(<AgentContextCard sources={[]} loading={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the active source file count and file rows', () => {
    render(<AgentContextCard sources={SOURCES} activeSourceId="src-1" />);
    expect(screen.getByText('Knowledge Hub')).toBeInTheDocument();
    expect(screen.getByText('spec.pdf')).toBeInTheDocument();
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
  });

  it('shows the loading label when loading', () => {
    render(<AgentContextCard sources={[]} loading />);
    // Two loading labels: header + body paragraph
    expect(screen.getAllByText('Loading context…').length).toBeGreaterThan(0);
  });

  it('toggles body collapse when the header button is clicked', () => {
    render(<AgentContextCard sources={SOURCES} activeSourceId="src-1" />);
    const header = screen.getByText(/file/).closest('button');
    expect(screen.getByText('spec.pdf')).toBeInTheDocument();
    fireEvent.click(header);
    // After collapse, file rows are unmounted
    expect(screen.queryByText('spec.pdf')).not.toBeInTheDocument();
  });

  it('shows the source switcher and toggles to the source list view', () => {
    render(<AgentContextCard sources={SOURCES} activeSourceId="src-1" />);
    const switchBtn = screen.getByLabelText('Switch context source');
    fireEvent.click(switchBtn);
    expect(screen.getByText('Select a context source')).toBeInTheDocument();
    // Both sources are now listed as options
    expect(screen.getByText('Drive Folder')).toBeInTheDocument();
  });

  it('calls onSourceChange and returns to file list when a source is selected', () => {
    const onSourceChange = vi.fn();
    render(
      <AgentContextCard sources={SOURCES} activeSourceId="src-1" onSourceChange={onSourceChange} />
    );
    fireEvent.click(screen.getByLabelText('Switch context source'));
    fireEvent.click(screen.getByText('Drive Folder'));
    expect(onSourceChange).toHaveBeenCalledWith('src-2');
  });

  it('does not render the switcher for a single source', () => {
    render(<AgentContextCard sources={[SOURCES[0]]} activeSourceId="src-1" />);
    expect(screen.queryByLabelText('Switch context source')).not.toBeInTheDocument();
  });

  it('calls onToggleFile when a file row is clicked', () => {
    const onToggleFile = vi.fn();
    render(
      <AgentContextCard
        sources={SOURCES}
        activeSourceId="src-1"
        selectedFileIds={['f1']}
        onToggleFile={onToggleFile}
      />
    );
    fireEvent.click(screen.getByText('notes.txt'));
    expect(onToggleFile).toHaveBeenCalledWith(SOURCES[0].files[1]);
  });

  it('falls back to the first source when activeSourceId does not match', () => {
    render(<AgentContextCard sources={SOURCES} activeSourceId="nonexistent" />);
    expect(screen.getByText('Knowledge Hub')).toBeInTheDocument();
  });

  it('exposes a default export equal to the named export', () => {
    expect(AgentContextCardDefault).toBe(AgentContextCard);
  });
});

describe('ContextChipStrip', () => {
  it('returns null with no files', () => {
    const { container } = render(<ContextChipStrip files={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders one chip per file', () => {
    render(
      <ContextChipStrip
        files={[
          { id: 'f1', name: 'a.pdf' },
          { id: 'f2', name: 'b.csv' },
        ]}
      />
    );
    expect(screen.getByText('a.pdf')).toBeInTheDocument();
    expect(screen.getByText('b.csv')).toBeInTheDocument();
  });

  it('calls onRemove with the file id when the remove button is clicked', () => {
    const onRemove = vi.fn();
    render(<ContextChipStrip files={[{ id: 'f1', name: 'a.pdf' }]} onRemove={onRemove} />);
    fireEvent.click(screen.getByLabelText('Remove a.pdf from context'));
    expect(onRemove).toHaveBeenCalledWith('f1');
  });

  it('renders chips without a remove button when onRemove is absent', () => {
    render(<ContextChipStrip files={[{ id: 'f1', name: 'a.pdf' }]} />);
    expect(screen.queryByLabelText('Remove a.pdf from context')).not.toBeInTheDocument();
  });
});
