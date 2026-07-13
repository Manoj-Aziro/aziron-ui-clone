import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  Upload: () => <span data-testid="upload-icon" />,
  Save: () => <span data-testid="save-icon" />,
  X: () => <span data-testid="x-icon" />,
}));

import PremiumMatrixActions from '../PremiumMatrixActions';

describe('PremiumMatrixActions', () => {
  it('renders the Edit button when not editing and fires onEdit', () => {
    const onEdit = vi.fn();
    render(<PremiumMatrixActions editing={false} onEdit={onEdit} />);
    expect(screen.queryByText('Save')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Edit'));
    expect(onEdit).toHaveBeenCalled();
  });

  it('disables Edit when in add band or add coverage mode', () => {
    render(<PremiumMatrixActions editing={false} onEdit={vi.fn()} addBandMode />);
    expect(screen.getByText('Edit').closest('button')).toBeDisabled();
  });

  it('renders import/save/cancel buttons when editing and fires handlers', () => {
    const onImport = vi.fn();
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(
      <PremiumMatrixActions
        editing
        onImport={onImport}
        onSave={onSave}
        onCancel={onCancel}
      />
    );
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Import spreadsheet'));
    fireEvent.click(screen.getByText('Save'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(onImport).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });

  it('disables the save button when saveDisabled', () => {
    render(<PremiumMatrixActions editing saveDisabled onSave={vi.fn()} />);
    expect(screen.getByText('Save').closest('button')).toBeDisabled();
  });
});
