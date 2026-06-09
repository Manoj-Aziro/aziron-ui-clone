import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CellAIPrompt from '../CellAIPrompt';

// Mock the API service
vi.mock('@/services/apiService', () => ({
  notebookAICellDiff: vi.fn(),
}));

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  Sparkles: (props) => <svg data-testid="sparkles-icon" {...props} />,
  SendHorizonal: (props) => <svg data-testid="send-icon" {...props} />,
  Loader2: (props) => <svg data-testid="loader-icon" {...props} />,
  Check: (props) => <svg data-testid="check-icon" {...props} />,
  X: (props) => <svg data-testid="x-icon" {...props} />,
  Play: (props) => <svg data-testid="play-icon" {...props} />,
  ChevronDown: (props) => <svg data-testid="chevron-down-icon" {...props} />,
}));

import { notebookAICellDiff } from '@/services/apiService';

const defaultProps = {
  token: 'test-token',
  cell: { id: 'cell-1', type: 'code', source: 'print("hello")' },
  cellIndex: 0,
  allCells: [
    { id: 'cell-1', type: 'code', source: 'print("hello")' },
    { id: 'cell-2', type: 'markdown', source: '# Title' },
  ],
  models: [],
  onApply: vi.fn(),
  onCancel: vi.fn(),
};

describe('CellAIPrompt', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders header with AI Assist label', () => {
    render(<CellAIPrompt {...defaultProps} />);
    expect(screen.getByText('AI Assist')).toBeInTheDocument();
  });

  it('displays (code cell) for code type', () => {
    render(<CellAIPrompt {...defaultProps} />);
    expect(screen.getByText('(code cell)')).toBeInTheDocument();
  });

  it('displays (markdown cell) for markdown type', () => {
    render(<CellAIPrompt {...defaultProps} cell={{ id: 'c1', type: 'markdown', source: '' }} />);
    expect(screen.getByText('(markdown cell)')).toBeInTheDocument();
  });

  it('renders textarea with placeholder', () => {
    render(<CellAIPrompt {...defaultProps} />);
    expect(screen.getByPlaceholderText(/What would you like me to do/)).toBeInTheDocument();
  });

  it('renders with initialPrompt value', () => {
    render(<CellAIPrompt {...defaultProps} initialPrompt="fix this code" />);
    expect(screen.getByDisplayValue('fix this code')).toBeInTheDocument();
  });

  it('renders default models when no models provided', () => {
    render(<CellAIPrompt {...defaultProps} />);
    const select = screen.getByRole('combobox');
    expect(select).toBeInTheDocument();
    expect(select.value).toBe('claude-sonnet-4-6');
  });

  it('renders custom models when provided', () => {
    const models = [
      { id: 'gpt-4', name: 'GPT-4', provider: 'openai' },
      { id: 'gpt-3.5', name: 'GPT-3.5', provider: 'openai' },
    ];
    render(<CellAIPrompt {...defaultProps} models={models} />);
    const select = screen.getByRole('combobox');
    expect(select.value).toBe('gpt-4');
  });

  it('calls onCancel when close button is clicked', () => {
    render(<CellAIPrompt {...defaultProps} />);
    // The close button is the first X icon button in header
    const buttons = screen.getAllByRole('button');
    const closeBtn = buttons.find((b) => b.title === 'Close');
    fireEvent.click(closeBtn);
    expect(defaultProps.onCancel).toHaveBeenCalled();
  });

  it('calls onCancel when Escape is pressed in textarea', () => {
    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.keyDown(textarea, { key: 'Escape' });
    expect(defaultProps.onCancel).toHaveBeenCalled();
  });

  it('send button is disabled when prompt is empty', () => {
    render(<CellAIPrompt {...defaultProps} />);
    const sendBtn = screen.getByTitle('Send (⌘↵)');
    expect(sendBtn).toBeDisabled();
  });

  it('send button is enabled when prompt has text', () => {
    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'explain this' } });
    const sendBtn = screen.getByTitle('Send (⌘↵)');
    expect(sendBtn).not.toBeDisabled();
  });

  it('calls API on send and displays result', async () => {
    const mockResult = {
      operations: [{ action: 'modify_current', content: 'print("world")', cell_type: 'code' }],
      explanation: 'Changed hello to world',
    };
    notebookAICellDiff.mockResolvedValue(mockResult);

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'change hello to world' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('Changed hello to world')).toBeInTheDocument();
    });
    expect(screen.getByText('print("world")')).toBeInTheDocument();
  });

  it('sends request on Ctrl+Enter', async () => {
    notebookAICellDiff.mockResolvedValue({ operations: [], explanation: '' });
    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'do something' } });
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(notebookAICellDiff).toHaveBeenCalled();
    });
  });

  it('displays error message on API failure', async () => {
    notebookAICellDiff.mockRejectedValue(new Error('Network error'));
    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('Network error')).toBeInTheDocument();
    });
  });

  it('shows loading state while waiting for response', async () => {
    let resolvePromise;
    notebookAICellDiff.mockImplementation(
      () =>
        new Promise((r) => {
          resolvePromise = r;
        })
    );

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    expect(await screen.findByText('Thinking…')).toBeInTheDocument();
    resolvePromise({ operations: [], explanation: '' });
  });

  it('calls onApply with shouldRun=false when Accept is clicked', async () => {
    const ops = [{ action: 'modify_current', content: 'new code' }];
    notebookAICellDiff.mockResolvedValue({ operations: ops, explanation: '' });

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('Accept')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Accept'));
    expect(defaultProps.onApply).toHaveBeenCalledWith(ops, false);
  });

  it('calls onApply with shouldRun=true when Accept & Run is clicked', async () => {
    const ops = [{ action: 'insert_after', content: 'x = 1', cell_type: 'code' }];
    notebookAICellDiff.mockResolvedValue({ operations: ops, explanation: '' });

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'add cell' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('Accept & Run')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Accept & Run'));
    expect(defaultProps.onApply).toHaveBeenCalledWith(ops, true);
  });

  it('renders OpBadge for each operation action type', async () => {
    const ops = [
      { action: 'modify_current', content: 'a' },
      { action: 'insert_after', content: 'b' },
      { action: 'insert_before', content: 'c' },
      { action: 'delete_current' },
    ];
    notebookAICellDiff.mockResolvedValue({ operations: ops, explanation: '' });

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('~ Replace cell')).toBeInTheDocument();
    });
    expect(screen.getByText('+ Insert after')).toBeInTheDocument();
    expect(screen.getByText('+ Insert before')).toBeInTheDocument();
    expect(screen.getByText('✕ Delete cell')).toBeInTheDocument();
  });

  it('renders unknown action as-is in OpBadge', async () => {
    const ops = [{ action: 'custom_action', content: 'x' }];
    notebookAICellDiff.mockResolvedValue({ operations: ops, explanation: '' });

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('custom_action')).toBeInTheDocument();
    });
  });

  it('does not render content for delete_current operations', async () => {
    const ops = [{ action: 'delete_current', content: 'should not show' }];
    notebookAICellDiff.mockResolvedValue({ operations: ops, explanation: '' });

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByText('✕ Delete cell')).toBeInTheDocument();
    });
    expect(screen.queryByText('should not show')).not.toBeInTheDocument();
  });

  it('changes placeholder after result is received', async () => {
    notebookAICellDiff.mockResolvedValue({
      operations: [{ action: 'modify_current', content: 'x' }],
      explanation: '',
    });

    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: 'test' } });
    fireEvent.click(screen.getByTitle('Send (⌘↵)'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Refine or ask a follow-up/)).toBeInTheDocument();
    });
  });

  it('allows changing the model selection', () => {
    render(<CellAIPrompt {...defaultProps} />);
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'claude-haiku-4-5-20251001' } });
    expect(select.value).toBe('claude-haiku-4-5-20251001');
  });

  it('does not send when prompt is whitespace only', () => {
    render(<CellAIPrompt {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/What would you like/);
    fireEvent.change(textarea, { target: { value: '   ' } });
    const sendBtn = screen.getByTitle('Send (⌘↵)');
    expect(sendBtn).toBeDisabled();
  });
});
