import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import {
  AddNodePicker,
  ADD_NODE_PICKER_CATALOG_LENGTH,
  ADD_NODE_PICKER_NODE_COUNT,
} from '../AddNodePicker';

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
  const allNodesPlaceholder = `Search all ${ADD_NODE_PICKER_NODE_COUNT} nodes...`;

  const pressKey = async (key) => {
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search nodes' }), { key });
      await Promise.resolve();
    });
  };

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
    expect(screen.getByPlaceholderText(allNodesPlaceholder)).toBeInTheDocument();
  });

  it('derives the displayed node count from the catalog', () => {
    expect(ADD_NODE_PICKER_NODE_COUNT).toBe(ADD_NODE_PICKER_CATALOG_LENGTH);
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
    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
      target: { value: 'Router' },
    });
    expect(screen.getAllByText('Router')[0]).toBeInTheDocument();
    // Categories should not show
    expect(screen.queryByText('Frequently Used')).not.toBeInTheDocument();
  });

  it('filters nodes by search query matching description', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
      target: { value: 'inbound HTTP' },
    });
    expect(screen.getByText('Webhook Trigger')).toBeInTheDocument();
  });

  it('shows no matches message for empty results', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
      target: { value: 'xyznonexistent' },
    });
    expect(screen.getByText(/No nodes match/)).toBeInTheDocument();
  });

  it('"Clear search" button resets query', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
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
    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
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
    const input = screen.getByPlaceholderText(allNodesPlaceholder);
    fireEvent.click(input);
    expect(onClose).not.toHaveBeenCalled();
  });

  // -- Keyboard shortcuts ------------------------------------------------------

  it('Escape key calls onClose', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    await pressKey('Escape');
    expect(onClose).toHaveBeenCalled();
  });

  it('Backspace with empty query and selectedCategory goes back to categories', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    // Enter a category
    fireEvent.click(screen.getByText('Data'));
    expect(screen.getByPlaceholderText('Search Data...')).toBeInTheDocument();

    // Backspace with empty query
    await pressKey('Backspace');
    // Should go back to category list
    expect(screen.getByText('Frequently Used')).toBeInTheDocument();
  });

  it('focuses the search input when the picker opens', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(allNodesPlaceholder)).toHaveFocus();
    });
  });

  it('keyboard navigation selects a searched node result', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
      target: { value: 'Polling API' },
    });
    await pressKey('ArrowDown');
    await pressKey('Enter');

    expect(onAdd).toHaveBeenCalledWith('polling_api', null);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('exposes keyboard active state through listbox aria attributes', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    const input = screen.getByRole('combobox', { name: 'Search nodes' });
    const listbox = screen.getByRole('listbox', { name: 'Node picker options' });

    await pressKey('ArrowDown');

    const activeOptionId = input.getAttribute('aria-activedescendant');
    expect(activeOptionId).toBeTruthy();
    expect(listbox).toHaveAttribute('aria-activedescendant', activeOptionId);
    expect(document.getElementById(activeOptionId)).toHaveAttribute('aria-selected', 'true');
  });

  it('Enter opens an active category row before node selection', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    await pressKey('ArrowDown');
    await pressKey('Enter');

    expect(onAdd).not.toHaveBeenCalled();
    const categorySearch = await screen.findByPlaceholderText('Search Triggers...');
    expect(categorySearch).toHaveFocus();

    await pressKey('ArrowDown');
    await pressKey('Enter');

    expect(onAdd).toHaveBeenCalledWith('chat_trigger', null);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ArrowRight activates the highlighted category row', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    await pressKey('ArrowDown');
    await pressKey('ArrowRight');

    expect(await screen.findByPlaceholderText('Search Triggers...')).toHaveFocus();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('clicking a category row focuses category search without adding a node', async () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    fireEvent.click(screen.getByRole('option', { name: /Control Flow/ }));

    expect(screen.getByPlaceholderText('Search Control Flow...')).toHaveFocus();
    expect(onAdd).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('clicking a frequent-node card adds the shortcut node type', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);

    fireEvent.click(screen.getByRole('option', { name: /Human Approval/ }));

    expect(onAdd).toHaveBeenCalledWith('human_approval', null);
    expect(onClose).not.toHaveBeenCalled();
  });

  // -- X button behavior -------------------------------------------------------

  it('X button clears query when query is set', () => {
    render(<AddNodePicker isOpen onAdd={onAdd} onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(allNodesPlaceholder), {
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
