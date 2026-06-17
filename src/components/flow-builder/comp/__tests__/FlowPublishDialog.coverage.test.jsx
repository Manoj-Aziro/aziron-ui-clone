import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { FlowPublishDialog } from '../FlowPublishDialog';

// i18n: return defaultValue interpolated with provided options when present.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, defOrOpts, maybeOpts) => {
      // Signatures used in source:
      //  t(key, defaultValue)
      //  t(key, defaultValue, { version })
      const defaultValue = typeof defOrOpts === 'string' ? defOrOpts : key;
      const opts = typeof defOrOpts === 'string' ? maybeOpts : defOrOpts;
      if (opts && typeof opts === 'object' && opts.version !== undefined) {
        return defaultValue.replace('{{version}}', opts.version);
      }
      return defaultValue;
    },
  }),
}));

// Lightweight lucide-react icon stubs so we can assert which icon is rendered.
vi.mock('lucide-react', () => ({
  Globe: (props) => <svg data-testid="icon-globe" {...props} />,
  Loader2: (props) => <svg data-testid="icon-loader" {...props} />,
  Save: (props) => <svg data-testid="icon-save" {...props} />,
  Users: (props) => <svg data-testid="icon-users" {...props} />,
  Zap: (props) => <svg data-testid="icon-zap" {...props} />,
}));

// Dialog stub: expose onOpenChange via testid buttons, render children only when open.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, onOpenChange, children }) =>
    open ? (
      <div data-testid="dialog">
        <button data-testid="dialog-open-false" onClick={() => onOpenChange(false)}>
          close
        </button>
        <button data-testid="dialog-open-true" onClick={() => onOpenChange(true)}>
          open
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogDescription: ({ children }) => <div data-testid="dialog-description">{children}</div>,
  DialogHeader: ({ children }) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children }) => <h2 data-testid="dialog-title">{children}</h2>,
}));

vi.mock('@/components/ui/separator', () => ({
  Separator: (props) => <hr data-testid="separator" {...props} />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...rest }) => (
    <button onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  ),
}));

function setup(overrides = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    flowName: 'My Flow',
    busy: false,
    onConfirm: vi.fn(),
    versionLabel: undefined,
    ...overrides,
  };
  const utils = render(<FlowPublishDialog {...props} />);
  return { ...utils, props };
}

describe('FlowPublishDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing visible when open is false', () => {
    setup({ open: false });
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('renders title, description and flow name when open', () => {
    setup({ flowName: 'My Flow' });
    expect(screen.getByTestId('dialog')).toBeInTheDocument();
    expect(screen.getByText('Publish this flow?')).toBeInTheDocument();
    expect(screen.getByText('My Flow')).toBeInTheDocument();
    expect(
      screen.getByText(/will become visible to all logged-in users/i)
    ).toBeInTheDocument();
  });

  it('falls back to default name when flowName is empty', () => {
    setup({ flowName: '' });
    expect(screen.getByText('This flow')).toBeInTheDocument();
  });

  it('falls back to default name when flowName is undefined', () => {
    setup({ flowName: undefined });
    expect(screen.getByText('This flow')).toBeInTheDocument();
  });

  it('shows the Zap icon and config copy when no versionLabel', () => {
    setup({ versionLabel: undefined });
    expect(screen.getByTestId('icon-zap')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-save')).not.toBeInTheDocument();
    expect(
      screen.getByText('Latest flow configuration will be shared')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Users will access this flow with its current saved setup.')
    ).toBeInTheDocument();
  });

  it('shows the Save icon and version copy with interpolated version when versionLabel set', () => {
    setup({ versionLabel: 'v3' });
    expect(screen.getByTestId('icon-save')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-zap')).not.toBeInTheDocument();
    expect(screen.getByText('Publishing version v3')).toBeInTheDocument();
    expect(
      screen.getByText('The current saved version will be the one users see and run.')
    ).toBeInTheDocument();
  });

  it('renders static info sections (visibility + secrets)', () => {
    setup();
    expect(screen.getByText('Visible to all users')).toBeInTheDocument();
    expect(
      screen.getByText('Anyone logged in can find and run this flow from the Flows page.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Secrets and variables will not be shared publicly')
    ).toBeInTheDocument();
    expect(screen.getByTestId('icon-users')).toBeInTheDocument();
  });

  it('shows Globe icon on confirm button when not busy', () => {
    setup({ busy: false });
    expect(screen.queryByTestId('icon-loader')).not.toBeInTheDocument();
    // Globe appears in header, info section, and confirm button.
    expect(screen.getAllByTestId('icon-globe').length).toBeGreaterThanOrEqual(3);
  });

  it('shows the spinner on confirm button when busy', () => {
    setup({ busy: true });
    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
  });

  it('calls onConfirm when the Publish button is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Publish'));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onOpenChange(false) when the Cancel button is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Cancel'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('disables both buttons when busy is true', () => {
    setup({ busy: true });
    expect(screen.getByText('Cancel').closest('button')).toBeDisabled();
    expect(screen.getByText('Publish').closest('button')).toBeDisabled();
  });

  it('does not disable buttons when not busy', () => {
    setup({ busy: false });
    expect(screen.getByText('Cancel').closest('button')).not.toBeDisabled();
    expect(screen.getByText('Publish').closest('button')).not.toBeDisabled();
  });

  it('forwards onOpenChange when dialog requests a change and not busy', () => {
    const { props } = setup({ busy: false });
    fireEvent.click(screen.getByTestId('dialog-open-false'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('blocks onOpenChange via the dialog wrapper when busy', () => {
    const { props } = setup({ busy: true });
    fireEvent.click(screen.getByTestId('dialog-open-false'));
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it('uses the default busy value (false) when prop omitted', () => {
    render(
      <FlowPublishDialog
        open
        onOpenChange={vi.fn()}
        flowName="Flow"
        onConfirm={vi.fn()}
      />
    );
    // Not busy -> no loader, buttons enabled.
    expect(screen.queryByTestId('icon-loader')).not.toBeInTheDocument();
    expect(screen.getByText('Publish').closest('button')).not.toBeDisabled();
  });
});
