import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import InsurerSectionActions from '../InsurerSectionActions';

vi.mock('lucide-react', () => ({
  Building2: () => <span />,
  X: () => <span data-testid="x-icon" />,
  Save: () => <span data-testid="save-icon" />,
  Edit2: () => <span data-testid="edit-icon" />,
  CheckCircle2: () => <span data-testid="check-icon" />,
  Loader2: () => <span data-testid="loader-icon" />,
}));

const defaultViewProps = {
  editing: false,
  saved: false,
  isSaving: false,
  onStartEdit: vi.fn(),
  onCancelEdit: vi.fn(),
  onSave: vi.fn(),
};

describe('InsurerSectionActions — view mode', () => {
  it('renders an Edit button when not editing', () => {
    render(<InsurerSectionActions {...defaultViewProps} />);
    expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
  });

  it('calls onStartEdit when Edit button is clicked', async () => {
    const user = userEvent.setup();
    const onStartEdit = vi.fn();
    render(<InsurerSectionActions {...defaultViewProps} onStartEdit={onStartEdit} />);
    await user.click(screen.getByRole('button', { name: /edit/i }));
    expect(onStartEdit).toHaveBeenCalledOnce();
  });

  it('shows "Changes saved" indicator when saved is true', () => {
    render(<InsurerSectionActions {...defaultViewProps} saved />);
    expect(screen.getByText('Changes saved')).toBeInTheDocument();
  });

  it('does not show "Changes saved" when saved is false', () => {
    render(<InsurerSectionActions {...defaultViewProps} saved={false} />);
    expect(screen.queryByText('Changes saved')).not.toBeInTheDocument();
  });

  it('does not show Cancel or Save buttons when not editing', () => {
    render(<InsurerSectionActions {...defaultViewProps} />);
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
  });
});

describe('InsurerSectionActions — editing mode', () => {
  const editingProps = { ...defaultViewProps, editing: true };

  it('renders Cancel and Save buttons when editing', () => {
    render(<InsurerSectionActions {...editingProps} />);
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
  });

  it('calls onCancelEdit when Cancel is clicked', async () => {
    const user = userEvent.setup();
    const onCancelEdit = vi.fn();
    render(<InsurerSectionActions {...editingProps} onCancelEdit={onCancelEdit} />);
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onCancelEdit).toHaveBeenCalledOnce();
  });

  it('calls onSave when Save is clicked', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<InsurerSectionActions {...editingProps} onSave={onSave} />);
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it('disables both buttons when isSaving is true', () => {
    render(<InsurerSectionActions {...editingProps} isSaving />);
    const buttons = screen.getAllByRole('button');
    buttons.forEach((btn) => expect(btn).toBeDisabled());
  });

  it('shows "Saving…" label and loader icon when isSaving', () => {
    render(<InsurerSectionActions {...editingProps} isSaving />);
    expect(screen.getByText('Saving…')).toBeInTheDocument();
    expect(screen.getByTestId('loader-icon')).toBeInTheDocument();
  });

  it('shows "Save" label when not saving', () => {
    render(<InsurerSectionActions {...editingProps} isSaving={false} />);
    expect(screen.getByText('Save')).toBeInTheDocument();
    expect(screen.queryByText('Saving…')).not.toBeInTheDocument();
  });

  it('does not show Edit button when editing', () => {
    render(<InsurerSectionActions {...editingProps} />);
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
  });
});
