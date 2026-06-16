import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  CheckCircle2: () => <span data-testid="check-icon" />,
  Edit2: () => <span data-testid="edit-icon" />,
  Save: () => <span data-testid="save-icon" />,
  X: () => <span data-testid="x-icon" />,
}));

import EditSaveActions from '../EditSaveActions';

describe('EditSaveActions', () => {
  it('renders the editing toolbar with cancel and save', () => {
    const onCancel = vi.fn();
    const onSave = vi.fn();
    render(<EditSaveActions editing onCancel={onCancel} onSave={onSave} />);
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByText('Save'));
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalled();
  });

  it('disables save when saveDisabled is true', () => {
    render(<EditSaveActions editing saveDisabled onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Save').closest('button')).toBeDisabled();
  });

  it('renders the read-only state with an edit button', () => {
    const onEdit = vi.fn();
    render(<EditSaveActions editing={false} saved={false} onEdit={onEdit} />);
    fireEvent.click(screen.getByText('Edit'));
    expect(onEdit).toHaveBeenCalled();
    expect(screen.queryByText('Changes saved')).not.toBeInTheDocument();
  });

  it('shows the saved indicator when saved is true', () => {
    render(<EditSaveActions editing={false} saved onEdit={vi.fn()} />);
    expect(screen.getByText('Changes saved')).toBeInTheDocument();
  });
});
