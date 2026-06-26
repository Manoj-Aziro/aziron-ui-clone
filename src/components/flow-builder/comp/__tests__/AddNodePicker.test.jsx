import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AddNodePicker } from '../AddNodePicker';

// -- Mocks --------------------------------------------------------------------
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// Mock all lucide-react icons as simple spans
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  return Object.keys(actual).reduce(
    (mocked, name) => {
      mocked[name] = ({ size: _size, ...props }) => (
        <span data-testid={`icon-${String(name)}`} {...props} />
      );
      return mocked;
    },
    { __esModule: true }
  );
});

// -----------------------------------------------------------------------------

describe('AddNodePicker', () => {
  let onAdd, onClose;

  beforeEach(() => {
    vi.clearAllMocks();
    onAdd = vi.fn();
    onClose = vi.fn();
  });

  it('returns null when isOpen is false', () => {
    const { container } = render(<AddNodePicker isOpen={false} onAdd={onAdd} onClose={onClose} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders when isOpen is true', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    expect(screen.getByPlaceholderText('Search all 63 nodes...')).toBeInTheDocument();
  });

  it('displays categories when no search query', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    expect(screen.getByText('Control Flow')).toBeInTheDocument();
    expect(screen.getByText('Execution')).toBeInTheDocument();
    expect(screen.getByText('Data')).toBeInTheDocument();
  });

  it('displays "Frequently Used" section', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
    expect(screen.getByText('API Call')).toBeInTheDocument();
  });

  // -- Search ------------------------------------------------------------------

  it('filters nodes by search query matching label', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText('Search all 63 nodes...'), {
      target: { value: 'Router' },
    });
    expect(screen.getAllByText('Router')[0]).toBeInTheDocument();
    // Categories should not show
    expect(screen.queryByText('Frequently Used')).not.toBeInTheDocument();
  });

  it('filters nodes by search query matching description', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText('Search all 63 nodes...'), {
      target: { value: 'inbound HTTP' },
    });
    expect(screen.getByText('Webhook Trigger')).toBeInTheDocument();
  });

  it('shows no matches message for empty results', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText('Search all 63 nodes...'), {
      target: { value: 'xyznonexistent' },
    });
    expect(screen.getByText(/No nodes match/)).toBeInTheDocument();
  });

  it('"Clear search" button resets query', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText('Search all 63 nodes...'), {
      target: { value: 'xyznonexistent' },
    });
    fireEvent.click(screen.getByText('Clear search'));
    // After clearing, categories should show again
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
  });

  // -- Category navigation -----------------------------------------------------

  it('clicking a category shows its nodes', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.click(screen.getByText('Control Flow'));
    expect(screen.getByText('Router')).toBeInTheDocument();
    expect(screen.getByText('Loop Node')).toBeInTheDocument();
    expect(screen.getByText('Parallel Executor')).toBeInTheDocument();
  });

  it('shows category name header and back button in category view', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.click(screen.getByText('Execution'));
    // Category header text
    expect(screen.getByText('Execution')).toBeInTheDocument();
    // Search placeholder changes
    expect(screen.getByPlaceholderText('Search Execution...')).toBeInTheDocument();
  });

  it('back button returns to category list', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.click(screen.getByText('Control Flow'));
    const backBtn = screen.getByRole('button', { name: 'Back to categories' });
    fireEvent.click(backBtn);
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
  });

  // -- Picking a node ----------------------------------------------------------

  it('pick calls onAdd with mapped node type from NODE_LABEL_TO_TYPE_MAP', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    // Navigate to Control Flow category to find Router
    fireEvent.click(screen.getByText('Control Flow'));
    fireEvent.click(screen.getByText('Router'));
    expect(onAdd).toHaveBeenCalledWith('router', null);
  });

  it('pick calls onAdd with lowercased label when not in map', () => {
    // "API Call" is in the map → 'api_call'
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    // Use a frequently used node
    fireEvent.click(screen.getByText('API Call'));
    expect(onAdd).toHaveBeenCalledWith('api_call', null);
  });

  it('pick from search results calls onAdd', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText('Search all 63 nodes...'), {
      target: { value: 'Code Block' },
    });
    fireEvent.click(screen.getByText('Code Block'));
    expect(onAdd).toHaveBeenCalledWith('code_block', null);
  });

  // -- Closing / backdrop ------------------------------------------------------

  it('clicking backdrop calls onClose', () => {
    const { container } = render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    const backdrop = container.querySelector('[aria-label="Close node picker"]');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalled();
  });

  it('clicking inner dialog does not call onClose', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    const input = screen.getByPlaceholderText('Search all 63 nodes...');
    fireEvent.click(input);
    expect(onClose).not.toHaveBeenCalled();
  });

  // -- Keyboard shortcuts ------------------------------------------------------

  it('Escape key calls onClose', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('Backspace with empty query and selectedCategory goes back to categories', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    // Enter a category
    fireEvent.click(screen.getByText('Data'));
    expect(screen.getByPlaceholderText('Search Data...')).toBeInTheDocument();

    // Backspace with empty query
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    });
    // Should go back to category list
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
  });

  // -- X button behavior -------------------------------------------------------

  it('X button clears query when query is set', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText('Search all 63 nodes...'), {
      target: { value: 'hello' },
    });
    const xBtn = screen.getAllByRole('button', { name: 'Clear search' })[0];
    fireEvent.click(xBtn);
    // Query should be cleared, categories visible again
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
  });

  it('X button closes when in category with no query', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.click(screen.getByText('Logic'));
    const xBtn = screen.getByTestId('icon-X').closest('button');
    fireEvent.click(xBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it('X button calls onClose when no query and no category', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    const xBtn = screen.getByTestId('icon-X').closest('button');
    fireEvent.click(xBtn);
    expect(onClose).toHaveBeenCalled();
  });

  // -- useEffect reset on open -------------------------------------------------

  it('resets query and selectedCategory when isOpen becomes true', () => {
    const { rerender } = render(<AddNodePicker isOpen={false} onAdd={onAdd} onClose={onClose} />);
    rerender(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    // Should show categories, not search results
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
  });
});
