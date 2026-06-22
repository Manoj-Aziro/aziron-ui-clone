import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ForkFlowDialog } from '../ForkFlowDialog';

// Stub lucide-react icons used by the underlying Dialog (X close icon).
vi.mock('lucide-react', () => ({
  X: () => <span data-testid="x-icon" />,
}));

describe('ForkFlowDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render dialog content when closed', () => {
    render(
      <ForkFlowDialog
        open={false}
        onOpenChange={vi.fn()}
        sourceFlow={{ id: 'f1', name: 'My Flow' }}
        onConfirm={vi.fn()}
      />
    );

    // Radix Portal only mounts content when open.
    expect(screen.queryByText('Fork flow')).not.toBeInTheDocument();
  });

  it('renders header, description and defaults derived from sourceFlow', () => {
    render(
      <ForkFlowDialog
        open
        onOpenChange={vi.fn()}
        sourceFlow={{
          id: 'f1',
          name: 'My Flow',
          description: 'orig desc',
          visibility: 'public',
        }}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('Fork flow')).toBeInTheDocument();
    expect(
      screen.getByText('Create a copy of this flow with a new name and visibility.')
    ).toBeInTheDocument();

    // defaultName = `${name} copy`
    expect(screen.getByDisplayValue('My Flow copy')).toBeInTheDocument();
    // defaultDescription pulled from sourceFlow
    expect(screen.getByDisplayValue('orig desc')).toBeInTheDocument();
    // visibility === 'public' branch -> select defaults to public
    const select = screen.getByRole('combobox');
    expect(select.value).toBe('public');
  });

  it('falls back to defaults when sourceFlow fields are missing', () => {
    render(
      <ForkFlowDialog open onOpenChange={vi.fn()} sourceFlow={undefined} onConfirm={vi.fn()} />
    );

    // defaultName falls back to 'Flow copy'
    expect(screen.getByDisplayValue('Flow copy')).toBeInTheDocument();
    // description default is empty string
    const textarea = screen.getByPlaceholderText('Optional description');
    expect(textarea.value).toBe('');
    // visibility default private branch
    const select = screen.getByRole('combobox');
    expect(select.value).toBe('private');
  });

  it('treats non-public visibility as private', () => {
    render(
      <ForkFlowDialog
        open
        onOpenChange={vi.fn()}
        sourceFlow={{ name: 'X', visibility: 'something-else' }}
        onConfirm={vi.fn()}
      />
    );
    expect(screen.getByRole('combobox').value).toBe('private');
  });

  it('updates name, description and visibility via inputs', () => {
    render(
      <ForkFlowDialog
        open
        onOpenChange={vi.fn()}
        sourceFlow={{ id: 'f1', name: 'My Flow' }}
        onConfirm={vi.fn()}
      />
    );

    const nameInput = screen.getByPlaceholderText('Flow copy name');
    fireEvent.change(nameInput, { target: { value: 'Renamed' } });
    expect(nameInput.value).toBe('Renamed');

    const descInput = screen.getByPlaceholderText('Optional description');
    fireEvent.change(descInput, { target: { value: 'new description' } });
    expect(descInput.value).toBe('new description');

    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'public' } });
    expect(select.value).toBe('public');
  });

  it('calls onConfirm with trimmed values and closes on Create fork', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ForkFlowDialog
        open
        onOpenChange={onOpenChange}
        sourceFlow={{ id: 'f1', name: 'My Flow' }}
        onConfirm={onConfirm}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Flow copy name'), {
      target: { value: '  Trimmed Name  ' },
    });
    fireEvent.change(screen.getByPlaceholderText('Optional description'), {
      target: { value: '  desc with spaces  ' },
    });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'public' } });

    fireEvent.click(screen.getByRole('button', { name: /create fork/i }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({
      name: 'Trimmed Name',
      description: 'desc with spaces',
      visibility: 'public',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not confirm and keeps button disabled when name is whitespace only', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ForkFlowDialog
        open
        onOpenChange={onOpenChange}
        sourceFlow={{ id: 'f1', name: 'My Flow' }}
        onConfirm={onConfirm}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Flow copy name'), {
      target: { value: '   ' },
    });

    const createBtn = screen.getByRole('button', { name: /create fork/i });
    expect(createBtn).toBeDisabled();

    // Clicking should be a no-op (early return on empty trimmed name).
    fireEvent.click(createBtn);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('does not throw when onConfirm is omitted (optional chaining branch)', () => {
    const onOpenChange = vi.fn();
    render(
      <ForkFlowDialog
        open
        onOpenChange={onOpenChange}
        sourceFlow={{ id: 'f1', name: 'My Flow' }}
        onConfirm={undefined}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /create fork/i }));
    // Even without onConfirm, the dialog should still request close.
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes via Cancel button', () => {
    const onOpenChange = vi.fn();
    render(
      <ForkFlowDialog
        open
        onOpenChange={onOpenChange}
        sourceFlow={{ id: 'f1', name: 'My Flow' }}
        onConfirm={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('builds formKey using name when id is absent', () => {
    // Source flow with only a name; ensures the `sourceFlow?.name` formKey fallback path renders.
    render(
      <ForkFlowDialog
        open
        onOpenChange={vi.fn()}
        sourceFlow={{ name: 'NameOnly' }}
        onConfirm={vi.fn()}
      />
    );
    expect(screen.getByDisplayValue('NameOnly copy')).toBeInTheDocument();
  });
});
