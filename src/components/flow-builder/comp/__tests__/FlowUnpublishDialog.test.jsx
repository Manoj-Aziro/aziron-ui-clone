import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FlowUnpublishDialog } from '../FlowUnpublishDialog';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_k, fallback, opts) =>
      opts && opts.name ? `${fallback}`.replace(/\{\{name\}\}/g, opts.name) : fallback,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));
vi.mock('lucide-react', () => ({
  Globe: () => <span data-testid="globe" />,
  Loader2: () => <span data-testid="loader" />,
}));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) =>
    open ? (
      <div data-testid="dialog">
        <span data-testid="dialog-overlay-close" onClick={() => onOpenChange(false)}>
          overlay
        </span>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div>{children}</div>,
  DialogDescription: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <div>{children}</div>,
}));

describe('FlowUnpublishDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders with flow name and confirms', () => {
    const onConfirm = vi.fn();
    render(
      <FlowUnpublishDialog open onOpenChange={vi.fn()} flowName="My Flow" onConfirm={onConfirm} />
    );
    expect(screen.getByText(/Unpublish "My Flow"/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Unpublish'));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('uses default name when flowName missing', () => {
    render(<FlowUnpublishDialog open onOpenChange={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText(/Unpublish "this flow"/)).toBeInTheDocument();
  });

  it('shows loader and disables when busy', () => {
    render(
      <FlowUnpublishDialog open busy onOpenChange={vi.fn()} flowName="X" onConfirm={vi.fn()} />
    );
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    screen.getAllByRole('button').forEach((b) => expect(b).toBeDisabled());
  });

  it('cancel closes the dialog', () => {
    const onOpenChange = vi.fn();
    render(
      <FlowUnpublishDialog open onOpenChange={onOpenChange} flowName="X" onConfirm={vi.fn()} />
    );
    fireEvent.click(screen.getByText('Keep published'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not render when closed', () => {
    render(
      <FlowUnpublishDialog open={false} onOpenChange={vi.fn()} flowName="X" onConfirm={vi.fn()} />
    );
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('forwards dialog onOpenChange when not busy', () => {
    const onOpenChange = vi.fn();
    render(
      <FlowUnpublishDialog open onOpenChange={onOpenChange} flowName="X" onConfirm={vi.fn()} />
    );
    fireEvent.click(screen.getByTestId('dialog-overlay-close'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('blocks dialog onOpenChange while busy', () => {
    const onOpenChange = vi.fn();
    render(
      <FlowUnpublishDialog open busy onOpenChange={onOpenChange} flowName="X" onConfirm={vi.fn()} />
    );
    fireEvent.click(screen.getByTestId('dialog-overlay-close'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
