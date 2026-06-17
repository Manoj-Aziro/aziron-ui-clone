import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import EditSaveActions from '../EditSaveActions';

describe('EditSaveActions', () => {
  it('renders Edit button (and no "Changes saved") when not editing and not saved', () => {
    const onEdit = vi.fn();
    render(<EditSaveActions editing={false} saved={false} onEdit={onEdit} />);

    const editBtn = screen.getByRole('button', { name: /edit/i });
    expect(editBtn).toBeInTheDocument();
    expect(screen.queryByText(/changes saved/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();

    fireEvent.click(editBtn);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('shows "Changes saved" indicator when saved is true and not editing', () => {
    render(<EditSaveActions editing={false} saved onEdit={vi.fn()} />);

    expect(screen.getByText(/changes saved/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit/i })).toBeInTheDocument();
  });

  it('renders Cancel and Save buttons when editing', () => {
    const onCancel = vi.fn();
    const onSave = vi.fn();
    render(
      <EditSaveActions
        editing
        saved={false}
        onCancel={onCancel}
        onSave={onSave}
        saveDisabled={false}
      />,
    );

    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    const saveBtn = screen.getByRole('button', { name: /save/i });

    expect(cancelBtn).toBeInTheDocument();
    expect(saveBtn).toBeInTheDocument();
    expect(saveBtn).not.toBeDisabled();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/changes saved/i)).not.toBeInTheDocument();

    fireEvent.click(cancelBtn);
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(saveBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('disables the Save button when saveDisabled is true', () => {
    const onSave = vi.fn();
    render(
      <EditSaveActions editing saveDisabled onCancel={vi.fn()} onSave={onSave} />,
    );

    const saveBtn = screen.getByRole('button', { name: /save/i });
    expect(saveBtn).toBeDisabled();
  });
});
