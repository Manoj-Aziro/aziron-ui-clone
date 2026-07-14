import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FlowPublishDialog } from '../FlowPublishDialog';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_k, fallback, opts) =>
      opts && opts.version ? `${fallback}`.replace('{{version}}', opts.version) : fallback,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));
vi.mock('lucide-react', () => ({
  Globe: () => <span data-testid="globe" />,
  Loader2: () => <span data-testid="loader" />,
  Save: () => <span data-testid="save" />,
  Users: () => <span data-testid="users" />,
  Zap: () => <span data-testid="zap" />,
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
vi.mock('@/components/ui/separator', () => ({ Separator: () => <hr /> }));

describe('FlowPublishDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders with version label and confirms', () => {
    const onConfirm = vi.fn();
    render(
      <FlowPublishDialog
        open
        onOpenChange={vi.fn()}
        flowName="My Flow"
        onConfirm={onConfirm}
        versionLabel="v3"
      />
    );
    expect(screen.getByText('My Flow')).toBeInTheDocument();
    expect(screen.getByText(/Publishing version v3/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Publish'));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('renders config-title branch when no version label', () => {
    render(<FlowPublishDialog open onOpenChange={vi.fn()} flowName="" onConfirm={vi.fn()} />);
    expect(screen.getByText(/Latest flow configuration will be shared/)).toBeInTheDocument();
    expect(screen.getByText('This flow')).toBeInTheDocument();
  });

  it('disables buttons and shows loader when busy', () => {
    render(<FlowPublishDialog open busy onOpenChange={vi.fn()} flowName="X" onConfirm={vi.fn()} />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    screen.getAllByRole('button').forEach((b) => expect(b).toBeDisabled());
  });

  it('cancel closes the dialog', () => {
    const onOpenChange = vi.fn();
    render(<FlowPublishDialog open onOpenChange={onOpenChange} flowName="X" onConfirm={vi.fn()} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not render when closed', () => {
    render(
      <FlowPublishDialog open={false} onOpenChange={vi.fn()} flowName="X" onConfirm={vi.fn()} />
    );
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('forwards dialog onOpenChange when not busy', () => {
    const onOpenChange = vi.fn();
    render(<FlowPublishDialog open onOpenChange={onOpenChange} flowName="X" onConfirm={vi.fn()} />);
    fireEvent.click(screen.getByTestId('dialog-overlay-close'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('blocks dialog onOpenChange while busy', () => {
    const onOpenChange = vi.fn();
    render(
      <FlowPublishDialog open busy onOpenChange={onOpenChange} flowName="X" onConfirm={vi.fn()} />
    );
    fireEvent.click(screen.getByTestId('dialog-overlay-close'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
