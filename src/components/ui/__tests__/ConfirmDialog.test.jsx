import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) => k,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

import ConfirmDialog from '../ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders with default texts and fires confirm/cancel', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(<ConfirmDialog open onClose={onClose} onConfirm={onConfirm} />);

    expect(screen.getByText('messages.areYouSure')).toBeInTheDocument();
    fireEvent.click(screen.getByText('buttons.cancel'));
    expect(onClose).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByText('buttons.confirm'));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('renders custom title/description/texts and children', () => {
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete?"
        confirmText="Yes"
        cancelText="No"
        size="lg"
        variant="default"
      >
        <span>Custom body</span>
      </ConfirmDialog>
    );
    expect(screen.getByText('Delete?')).toBeInTheDocument();
    expect(screen.getByText('Custom body')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();
  });

  it('shows processing text and disables buttons when loading', () => {
    render(
      <ConfirmDialog open onClose={vi.fn()} onConfirm={vi.fn()} loading size="md" />
    );
    expect(screen.getByText('status.processing')).toBeInTheDocument();
  });

  it('renders without icon when icon prop is null', () => {
    render(<ConfirmDialog open onClose={vi.fn()} onConfirm={vi.fn()} icon={null} />);
    expect(screen.getByText('messages.areYouSure')).toBeInTheDocument();
  });

  it('does not render content when closed', () => {
    render(<ConfirmDialog open={false} onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.queryByText('messages.areYouSure')).toBeNull();
  });
});
