import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { AgentContextCard, ContextChipStrip } from '@/components/agent/AgentContextCard';
import AgentContextCardDefault from '@/components/agent/AgentContextCard';

const makeFile = (id, name, extra = {}) => ({ id, name, ...extra });

const makeSource = (id, label, kind, files) => ({ id, label, kind, files });

const twoSources = [
  makeSource('s1', 'Vector Source', 'vectordb', [
    makeFile('f1', 'report.pdf'),
    makeFile('f2', 'notes.txt'),
  ]),
  makeSource('s2', 'Folder Source', 'folder', [makeFile('f3', 'data.csv')]),
];

describe('AgentContextCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders null when not loading and there are no sources', () => {
    const { container } = render(<AgentContextCard sources={[]} loading={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('default export is the same component as the named export', () => {
    expect(AgentContextCardDefault).toBe(AgentContextCard);
  });

  it('renders the active source label and file count (plural) for >1 file', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="s1" />);
    expect(screen.getByText(/2 file/)).toBeInTheDocument();
    expect(screen.getAllByText('Vector Source').length).toBeGreaterThan(0);
    expect(screen.getByText('report.pdf')).toBeInTheDocument();
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
  });

  it('uses singular "file" when the active source has exactly one file', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="s2" />);
    const header = screen.getByText(/1 file/);
    expect(header.textContent).toContain('1 file');
    expect(header.textContent).not.toContain('1 files');
  });

  it('falls back to the first source when activeSourceId does not match', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="does-not-exist" />);
    expect(screen.getByText('report.pdf')).toBeInTheDocument();
    expect(screen.queryByText('data.csv')).not.toBeInTheDocument();
  });

  it('shows the loading state in header and body when loading with no sources', () => {
    render(<AgentContextCard sources={[]} loading />);
    const loadingTexts = screen.getAllByText('Loading context…');
    expect(loadingTexts.length).toBeGreaterThanOrEqual(1);
  });

  it('shows header loading text and still renders files when loading with sources', () => {
    render(<AgentContextCard sources={twoSources} loading activeSourceId="s1" />);
    expect(screen.getByText('Loading context…')).toBeInTheDocument();
    expect(screen.getByText('report.pdf')).toBeInTheDocument();
  });

  it('toggles the expanded body open/closed via the header button', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="s1" />);
    const expandButton = screen.getByRole('button', { expanded: true });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.click(expandButton);
    expect(screen.getByRole('button', { expanded: false })).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('does not render the switch button when only one source exists', () => {
    render(<AgentContextCard sources={[twoSources[0]]} activeSourceId="s1" />);
    expect(
      screen.queryByRole('button', { name: 'Switch context source' })
    ).not.toBeInTheDocument();
  });

  it('renders the switch button when more than one source exists', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="s1" />);
    expect(screen.getByRole('button', { name: 'Switch context source' })).toBeInTheDocument();
  });

  it('toggles to the source list view and back, calling onSourceChange on select', () => {
    const onSourceChange = vi.fn();
    render(
      <AgentContextCard
        sources={twoSources}
        activeSourceId="s1"
        onSourceChange={onSourceChange}
      />
    );

    const switchBtn = screen.getByRole('button', { name: 'Switch context source' });
    expect(switchBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(switchBtn);
    expect(switchBtn).toHaveAttribute('aria-pressed', 'true');

    expect(screen.getByText('Select a context source')).toBeInTheDocument();

    const listbox = screen.getByRole('listbox', { name: 'Context sources' });
    const options = within(listbox).getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveAttribute('aria-selected', 'false');
    expect(within(listbox).getByText('2')).toBeInTheDocument();
    expect(within(listbox).getByText('1')).toBeInTheDocument();

    fireEvent.click(options[1]);
    expect(onSourceChange).toHaveBeenCalledWith('s2');
    expect(screen.queryByText('Select a context source')).not.toBeInTheDocument();
  });

  it('handles selecting a source when onSourceChange is undefined (optional chaining)', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch context source' }));
    const listbox = screen.getByRole('listbox', { name: 'Context sources' });
    const options = within(listbox).getAllByRole('option');
    expect(() => fireEvent.click(options[1])).not.toThrow();
    expect(screen.queryByText('Select a context source')).not.toBeInTheDocument();
  });

  it('renders an svg icon for each source kind in the source list', () => {
    render(<AgentContextCard sources={twoSources} activeSourceId="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch context source' }));
    const listbox = screen.getByRole('listbox', { name: 'Context sources' });
    const options = within(listbox).getAllByRole('option');
    options.forEach((opt) => {
      expect(opt.querySelector('svg')).toBeTruthy();
    });
  });

  it('marks a file as selected and calls onToggleFile when a file row is clicked', () => {
    const onToggleFile = vi.fn();
    render(
      <AgentContextCard
        sources={twoSources}
        activeSourceId="s1"
        selectedFileIds={['f1']}
        onToggleFile={onToggleFile}
      />
    );

    const fileOptions = screen.getAllByRole('option');
    const selected = fileOptions.find((o) => o.getAttribute('title') === 'report.pdf');
    const unselected = fileOptions.find((o) => o.getAttribute('title') === 'notes.txt');
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(unselected).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(unselected);
    expect(onToggleFile).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'f2', name: 'notes.txt' })
    );
  });

  it('renders an empty file list gracefully when active source has no files', () => {
    const sources = [makeSource('e1', 'Empty Source', 'folder', [])];
    render(<AgentContextCard sources={sources} activeSourceId="e1" />);
    expect(screen.getByText(/0 files/)).toBeInTheDocument();
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryAllByRole('option')).toHaveLength(0);
  });

  it('applies a custom className to the root container', () => {
    const { container } = render(
      <AgentContextCard sources={twoSources} activeSourceId="s1" className="my-custom-class" />
    );
    expect(container.firstChild).toHaveClass('my-custom-class');
  });
});

describe('ContextChipStrip', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders null when there are no files', () => {
    const { container } = render(<ContextChipStrip files={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders null when files prop omitted entirely', () => {
    const { container } = render(<ContextChipStrip />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a chip per file with its name', () => {
    const files = [makeFile('a', 'alpha.pdf'), makeFile('b', 'beta.csv')];
    render(<ContextChipStrip files={files} />);
    const list = screen.getByRole('list', {
      name: 'Context files attached to your message',
    });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('alpha.pdf')).toBeInTheDocument();
    expect(screen.getByText('beta.csv')).toBeInTheDocument();
  });

  it('does not render remove buttons when onRemove is not provided', () => {
    const files = [makeFile('a', 'alpha.pdf')];
    render(<ContextChipStrip files={files} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders remove buttons and calls onRemove with the file id', () => {
    const onRemove = vi.fn();
    const files = [makeFile('a', 'alpha.pdf'), makeFile('b', 'beta.csv')];
    render(<ContextChipStrip files={files} onRemove={onRemove} />);

    const removeAlpha = screen.getByRole('button', {
      name: 'Remove alpha.pdf from context',
    });
    expect(removeAlpha).toBeInTheDocument();

    fireEvent.click(removeAlpha);
    expect(onRemove).toHaveBeenCalledWith('a');
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('applies a custom className to the strip container', () => {
    const { container } = render(
      <ContextChipStrip files={[makeFile('a', 'alpha.pdf')]} className="strip-class" />
    );
    expect(container.firstChild).toHaveClass('strip-class');
  });
});
