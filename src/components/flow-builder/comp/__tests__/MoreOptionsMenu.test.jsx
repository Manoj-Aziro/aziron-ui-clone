import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MoreOptionsMenu } from '../MoreOptionsMenu';

vi.mock('lucide-react', () => ({
  Download: () => <span data-testid="download" />,
  GitFork: () => <span data-testid="fork" />,
  Settings2: () => <span data-testid="settings" />,
  Share2: () => <span data-testid="share" />,
  Trash2: () => <span data-testid="trash" />,
}));
vi.mock('@/components/ui/popover', () => ({
  PopoverContent: ({ children }) => <div data-testid="popover">{children}</div>,
}));

const handlers = {
  onFork: vi.fn(),
  onExport: vi.fn(),
  onShare: vi.fn(),
  onSettings: vi.fn(),
  onDelete: vi.fn(),
};

describe('MoreOptionsMenu', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders all actions and fires handlers when canFork and canDelete', () => {
    render(<MoreOptionsMenu canFork {...handlers} />);
    fireEvent.click(screen.getByText('Fork'));
    fireEvent.click(screen.getByText('Export as JSON'));
    fireEvent.click(screen.getByText('Share'));
    fireEvent.click(screen.getByText('Settings'));
    fireEvent.click(screen.getByText('Delete'));
    expect(handlers.onFork).toHaveBeenCalled();
    expect(handlers.onExport).toHaveBeenCalled();
    expect(handlers.onShare).toHaveBeenCalled();
    expect(handlers.onSettings).toHaveBeenCalled();
    expect(handlers.onDelete).toHaveBeenCalled();
  });

  it('hides Fork when canFork is false', () => {
    render(<MoreOptionsMenu canFork={false} {...handlers} />);
    expect(screen.queryByText('Fork')).not.toBeInTheDocument();
    expect(screen.getByText('Export as JSON')).toBeInTheDocument();
  });

  it('hides Delete when canDelete is false', () => {
    render(<MoreOptionsMenu canFork {...handlers} canDelete={false} />);
    expect(screen.queryByText('Delete')).not.toBeInTheDocument();
  });
});
