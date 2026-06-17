import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FlowUnpublishDialog } from '../FlowUnpublishDialog';

// i18n: return the provided defaultValue (2nd or 3rd arg) with interpolation applied.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, defaultOrOptions, maybeOptions) => {
      const hasDefault = typeof defaultOrOptions === 'string';
      const defaultValue = hasDefault ? defaultOrOptions : key;
      const options = hasDefault ? maybeOptions : defaultOrOptions;
      let out = defaultValue;
      if (options && typeof options === 'object') {
        Object.entries(options).forEach(([name, val]) => {
          out = out.replace(new RegExp(`{{\\s*${name}\\s*}}`, 'g'), String(val));
        });
      }
      return out;
    },
  }),
}));

// Mock the Dialog so its onOpenChange handler is reachable via a test button.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) =>
    open ? (
      <div data-testid="dialog">
        <button
          type="button"
          data-testid="dialog-onopenchange-true"
          onClick={() => onOpenChange(true)}
        >
          trigger-open-change-true
        </button>
        <button
          type="button"
          data-testid="dialog-onopenchange-false"
          onClick={() => onOpenChange(false)}
        >
          trigger-open-change-false
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogDescription: ({ children }) => <p data-testid="dialog-description">{children}</p>,
  DialogHeader: ({ children }) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children }) => <h2 data-testid="dialog-title">{children}</h2>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, type, variant }) => (
    <button
      type={type || 'button'}
      onClick={onClick}
      disabled={disabled}
      data-variant={variant}
    >
      {children}
    </button>
  ),
}));

vi.mock('lucide-react', () => ({
  Globe: (props) => <svg data-testid="icon-globe" {...props} />,
  Loader2: (props) => <svg data-testid="icon-loader" {...props} />,
}));

function setup(overrides = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };
  const utils = render(<FlowUnpublishDialog {...props} />);
  return { ...utils, props };
}

describe('FlowUnpublishDialog', () => {
  it('does not render content when open is false', () => {
    setup({ open: false });
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('renders title and description with the provided flowName', () => {
    setup({ flowName: 'My Cool Flow' });
    expect(screen.getByTestId('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('dialog-title')).toHaveTextContent(
      'Unpublish "My Cool Flow"?'
    );
    expect(screen.getByTestId('dialog-description')).toHaveTextContent(
      'My Cool Flow will be hidden from other users and no longer listed as public.'
    );
    expect(screen.getByTestId('icon-globe')).toBeInTheDocument();
  });

  it('falls back to default name when flowName is not provided', () => {
    setup({ flowName: undefined });
    expect(screen.getByTestId('dialog-title')).toHaveTextContent(
      'Unpublish "this flow"?'
    );
    expect(screen.getByTestId('dialog-description')).toHaveTextContent(
      'this flow will be hidden from other users'
    );
  });

  it('falls back to default name when flowName is an empty string', () => {
    setup({ flowName: '' });
    expect(screen.getByTestId('dialog-title')).toHaveTextContent(
      'Unpublish "this flow"?'
    );
  });

  it('renders both action buttons by default and confirm has no spinner', () => {
    setup();
    expect(screen.getByText('Keep published')).toBeInTheDocument();
    expect(screen.getByText('Unpublish')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-loader')).not.toBeInTheDocument();
  });

  it('calls onOpenChange(false) when the cancel button is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Keep published'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('calls onConfirm when the confirm button is clicked', () => {
    const { props } = setup();
    fireEvent.click(screen.getByText('Unpublish'));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows the loader spinner and disables both buttons when busy', () => {
    setup({ busy: true });
    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
    const cancel = screen.getByText('Keep published').closest('button');
    const confirm = screen.getByTestId('icon-loader').closest('button');
    expect(cancel).toBeDisabled();
    expect(confirm).toBeDisabled();
  });

  it('does not show the loader spinner when not busy (default)', () => {
    setup({ busy: false });
    expect(screen.queryByTestId('icon-loader')).not.toBeInTheDocument();
    expect(screen.getByText('Keep published').closest('button')).not.toBeDisabled();
  });

  it('forwards Dialog onOpenChange when not busy', () => {
    const { props } = setup({ busy: false });
    fireEvent.click(screen.getByTestId('dialog-onopenchange-false'));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);

    props.onOpenChange.mockClear();
    fireEvent.click(screen.getByTestId('dialog-onopenchange-true'));
    expect(props.onOpenChange).toHaveBeenCalledWith(true);
  });

  it('blocks Dialog onOpenChange while busy', () => {
    const { props } = setup({ busy: true });
    fireEvent.click(screen.getByTestId('dialog-onopenchange-false'));
    fireEvent.click(screen.getByTestId('dialog-onopenchange-true'));
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });
});
