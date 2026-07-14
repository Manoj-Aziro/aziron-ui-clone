import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ForkFlowDialog } from '../ForkFlowDialog';

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div data-testid="dialog">{children}</div> : null),
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogDescription: ({ children }) => <div>{children}</div>,
  DialogFooter: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <div>{children}</div>,
}));

describe('ForkFlowDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders nothing-visible content when closed', () => {
    render(
      <ForkFlowDialog open={false} onOpenChange={vi.fn()} sourceFlow={null} onConfirm={vi.fn()} />
    );
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('prefills default name from source flow and submits trimmed values', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ForkFlowDialog
        open
        onOpenChange={onOpenChange}
        sourceFlow={{ id: '1', name: 'My Flow', description: 'desc', visibility: 'public' }}
        onConfirm={onConfirm}
      />
    );
    const nameInput = screen.getByPlaceholderText('Flow copy name');
    expect(nameInput.value).toBe('My Flow copy');

    fireEvent.change(nameInput, { target: { value: '  Renamed  ' } });
    fireEvent.change(screen.getByPlaceholderText('Optional description'), {
      target: { value: ' new desc ' },
    });
    fireEvent.change(screen.getByDisplayValue('Public'), { target: { value: 'private' } });

    fireEvent.click(screen.getByText('Create fork'));
    expect(onConfirm).toHaveBeenCalledWith({
      name: 'Renamed',
      description: 'new desc',
      visibility: 'private',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not confirm when name is blank', () => {
    const onConfirm = vi.fn();
    render(
      <ForkFlowDialog
        open
        onOpenChange={vi.fn()}
        sourceFlow={{ name: 'X' }}
        onConfirm={onConfirm}
      />
    );
    const nameInput = screen.getByPlaceholderText('Flow copy name');
    fireEvent.change(nameInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByText('Create fork'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancel button closes the dialog', () => {
    const onOpenChange = vi.fn();
    render(
      <ForkFlowDialog open onOpenChange={onOpenChange} sourceFlow={null} onConfirm={vi.fn()} />
    );
    fireEvent.click(screen.getByText('Cancel'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('falls back to default name when source has no name', () => {
    render(
      <ForkFlowDialog open onOpenChange={vi.fn()} sourceFlow={undefined} onConfirm={vi.fn()} />
    );
    expect(screen.getByPlaceholderText('Flow copy name').value).toBe('Flow copy');
  });
});
