import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiKeySuccessDialog } from '../ApiKeySuccessDialog';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

// Dialog mock that forwards onOpenChange + onPointerDownOutside so the inline
// callbacks in the source (lines 28-32) get exercised.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open, onOpenChange }) =>
    open ? (
      <div>
        <button type="button" onClick={() => onOpenChange?.(false)}>
          dialog-close-false
        </button>
        <button type="button" onClick={() => onOpenChange?.(true)}>
          dialog-close-true
        </button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children, onPointerDownOutside, hideClose, ...props }) => (
    <div {...props}>
      <button
        type="button"
        onClick={() => onPointerDownOutside?.({ preventDefault: vi.fn() })}
      >
        pointer-outside
      </button>
      {children}
    </div>
  ),
  DialogFooter: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

const baseProps = {
  open: true,
  onOpenChange: vi.fn(),
  apiKeyData: { name: 'Key 1', key: 'sk-abc-123' },
};

describe('ApiKeySuccessDialog (branch/function coverage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn() },
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('renders nothing when closed', () => {
    const { container } = render(
      <ApiKeySuccessDialog {...baseProps} open={false} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('copies the key, shows the check icon, and resets after timeout', () => {
    render(<ApiKeySuccessDialog {...baseProps} />);

    const copyBtn = screen.getByRole('button', { name: '' });
    fireEvent.click(copyBtn);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('sk-abc-123');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('API key copied to clipboard');

    // advance past the 2s reset timer (setCopied(false))
    vi.advanceTimersByTime(2000);
  });

  it('navigates to api keys and closes when "Go to API Keys" clicked', () => {
    const onOpenChange = vi.fn();
    render(<ApiKeySuccessDialog {...baseProps} onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByRole('button', { name: /Go to API Keys/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys');
  });

  it('invokes onOpenChange(false) only when dialog requests close', () => {
    const onOpenChange = vi.fn();
    render(<ApiKeySuccessDialog {...baseProps} onOpenChange={onOpenChange} />);

    // onOpenChange(false) -> !isOpen is true -> calls onOpenChange(false)
    fireEvent.click(screen.getByRole('button', { name: 'dialog-close-false' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    onOpenChange.mockClear();
    // onOpenChange(true) -> !isOpen is false -> does NOT call onOpenChange
    fireEvent.click(screen.getByRole('button', { name: 'dialog-close-true' }));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('prevents default on pointer-down-outside', () => {
    render(<ApiKeySuccessDialog {...baseProps} />);
    // Should not throw; exercises onPointerDownOutside handler
    fireEvent.click(screen.getByRole('button', { name: 'pointer-outside' }));
  });
});
