import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiKeySuccessDialog } from '../ApiKeySuccessDialog';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toastSuccess: vi.fn(),
  writeText: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

// Lightweight icon stubs so we can assert which icon is rendered.
vi.mock('lucide-react', () => ({
  Copy: (props) => <svg data-testid="icon-copy" {...props} />,
  Check: (props) => <svg data-testid="icon-check" {...props} />,
}));

// Stub the dialog primitives so we can drive the onOpenChange wrapper directly.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) =>
    open ? (
      <div data-testid="dialog">
        <button
          type="button"
          data-testid="dialog-close-trigger"
          onClick={() => onOpenChange(false)}
        >
          close-dialog
        </button>
        <button
          type="button"
          data-testid="dialog-open-trigger"
          onClick={() => onOpenChange(true)}
        >
          open-dialog
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children, onPointerDownOutside, hideClose, ...props }) => (
    <div
      data-testid="dialog-content"
      onPointerDown={(e) => onPointerDownOutside?.(e)}
      {...props}
    >
      {children}
    </div>
  ),
  DialogFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

const apiKeyData = { name: 'Key 1', key: 'sk-test-456' };

describe('ApiKeySuccessDialog (complementary coverage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: { writeText: (...args) => mocks.writeText(...args) },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when open is false', () => {
    render(
      <ApiKeySuccessDialog open={false} onOpenChange={vi.fn()} apiKeyData={apiKeyData} />
    );

    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('API Key Created Successfully')).not.toBeInTheDocument();
  });

  it('renders the key and the copy icon by default', () => {
    render(<ApiKeySuccessDialog open onOpenChange={vi.fn()} apiKeyData={apiKeyData} />);

    expect(screen.getByText('API Key Created Successfully')).toBeInTheDocument();
    expect(screen.getByText('User Data Api')).toBeInTheDocument();
    expect(screen.getByText('sk-test-456')).toBeInTheDocument();
    // Default state: copy icon is shown, check icon (inside code block toggle) is not.
    expect(screen.getByTestId('icon-copy')).toBeInTheDocument();
  });

  it('copies the key, fires toast, and swaps to the Check icon', () => {
    render(<ApiKeySuccessDialog open onOpenChange={vi.fn()} apiKeyData={apiKeyData} />);

    // The unnamed icon button is the copy button.
    const copyBtn = screen.getByRole('button', { name: '' });
    fireEvent.click(copyBtn);

    expect(mocks.writeText).toHaveBeenCalledWith('sk-test-456');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('API key copied to clipboard');
    // After copy, the copy-button now shows the Check icon (copied === true branch).
    expect(screen.getAllByTestId('icon-check').length).toBeGreaterThan(0);
  });

  it('resets the copied state to the Copy icon after the timeout', () => {
    vi.useFakeTimers();
    render(<ApiKeySuccessDialog open onOpenChange={vi.fn()} apiKeyData={apiKeyData} />);

    const copyBtn = screen.getByRole('button', { name: '' });
    act(() => {
      fireEvent.click(copyBtn);
    });

    // copied === true -> Check icon present in the copy button.
    expect(screen.getAllByTestId('icon-check').length).toBeGreaterThan(0);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // copied flipped back to false -> Copy icon shown again.
    expect(screen.getByTestId('icon-copy')).toBeInTheDocument();
  });

  it('goes to API keys: closes dialog and navigates', () => {
    const onOpenChange = vi.fn();
    render(<ApiKeySuccessDialog open onOpenChange={onOpenChange} apiKeyData={apiKeyData} />);

    fireEvent.click(screen.getByRole('button', { name: /Go to API Keys/i }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys');
  });

  it('calls onOpenChange(false) when the dialog requests to close', () => {
    const onOpenChange = vi.fn();
    render(<ApiKeySuccessDialog open onOpenChange={onOpenChange} apiKeyData={apiKeyData} />);

    // Drives the onOpenChange wrapper: !isOpen -> onOpenChange(false).
    fireEvent.click(screen.getByTestId('dialog-close-trigger'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does NOT call onOpenChange when the dialog requests to open (isOpen truthy branch)', () => {
    const onOpenChange = vi.fn();
    render(<ApiKeySuccessDialog open onOpenChange={onOpenChange} apiKeyData={apiKeyData} />);

    // isOpen === true -> !isOpen is false -> handler is a no-op.
    fireEvent.click(screen.getByTestId('dialog-open-trigger'));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('prevents default on pointer-down-outside the content', () => {
    render(<ApiKeySuccessDialog open onOpenChange={vi.fn()} apiKeyData={apiKeyData} />);

    const content = screen.getByTestId('dialog-content');
    const preventDefault = vi.fn();
    fireEvent.pointerDown(content, {});
    // Verify the handler is wired by dispatching a custom event with our spy.
    content.dispatchEvent(
      Object.assign(new Event('pointerdown', { bubbles: true }), { preventDefault })
    );
    // The onPointerDown forwards to onPointerDownOutside which calls e.preventDefault().
    expect(preventDefault).toHaveBeenCalled();
  });
});
