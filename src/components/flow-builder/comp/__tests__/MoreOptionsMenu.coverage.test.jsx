import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MoreOptionsMenu } from '../MoreOptionsMenu';

// PopoverContent renders inside a Radix Portal that needs a Popover Root
// context. Stub it to a plain wrapper so children render directly.
vi.mock('@/components/ui/popover', () => ({
  PopoverContent: ({ children, className, align, sideOffset }) => (
    <div
      data-testid="popover-content"
      data-align={align}
      data-side-offset={sideOffset}
      className={className}
    >
      {children}
    </div>
  ),
}));

// Stub icons to lightweight markers so we can assert their presence.
vi.mock('lucide-react', () => ({
  Download: (props) => <svg data-testid="icon-download" {...props} />,
  GitFork: (props) => <svg data-testid="icon-gitfork" {...props} />,
  Settings2: (props) => <svg data-testid="icon-settings" {...props} />,
  Share2: (props) => <svg data-testid="icon-share" {...props} />,
  Trash2: (props) => <svg data-testid="icon-trash" {...props} />,
}));

describe('MoreOptionsMenu', () => {
  const makeHandlers = () => ({
    onFork: vi.fn(),
    onExport: vi.fn(),
    onShare: vi.fn(),
    onSettings: vi.fn(),
    onDelete: vi.fn(),
  });

  it('renders the popover container with align/sideOffset props', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} />);
    const content = screen.getByTestId('popover-content');
    expect(content).toBeInTheDocument();
    expect(content).toHaveAttribute('data-align', 'end');
    expect(content).toHaveAttribute('data-side-offset', '4');
  });

  it('renders Export, Share and Settings options by default', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} />);
    expect(screen.getByText('Export as JSON')).toBeInTheDocument();
    expect(screen.getByText('Share')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('does NOT render Fork when canFork is falsy', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} canFork={false} />);
    expect(screen.queryByText('Fork')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-gitfork')).not.toBeInTheDocument();
  });

  it('renders Fork when canFork is true and fires onFork', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} canFork />);
    const forkBtn = screen.getByText('Fork');
    expect(forkBtn).toBeInTheDocument();
    expect(screen.getByTestId('icon-gitfork')).toBeInTheDocument();
    fireEvent.click(forkBtn);
    expect(h.onFork).toHaveBeenCalledTimes(1);
  });

  it('fires onExport when Export option is clicked', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} />);
    fireEvent.click(screen.getByText('Export as JSON'));
    expect(h.onExport).toHaveBeenCalledTimes(1);
  });

  it('fires onShare when Share option is clicked', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} />);
    fireEvent.click(screen.getByText('Share'));
    expect(h.onShare).toHaveBeenCalledTimes(1);
  });

  it('fires onSettings when Settings option is clicked', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} />);
    fireEvent.click(screen.getByText('Settings'));
    expect(h.onSettings).toHaveBeenCalledTimes(1);
  });

  it('renders Delete by default (canDelete defaults to true) and fires onDelete', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} />);
    const deleteBtn = screen.getByText('Delete');
    expect(deleteBtn).toBeInTheDocument();
    expect(screen.getByTestId('icon-trash')).toBeInTheDocument();
    fireEvent.click(deleteBtn);
    expect(h.onDelete).toHaveBeenCalledTimes(1);
  });

  it('does NOT render Delete when canDelete is false', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} canDelete={false} />);
    expect(screen.queryByText('Delete')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-trash')).not.toBeInTheDocument();
  });

  it('renders all options together when canFork and canDelete are true', () => {
    const h = makeHandlers();
    render(<MoreOptionsMenu {...h} canFork canDelete />);
    expect(screen.getByText('Fork')).toBeInTheDocument();
    expect(screen.getByText('Export as JSON')).toBeInTheDocument();
    expect(screen.getByText('Share')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(screen.getByText('Delete')).toBeInTheDocument();
  });
});
