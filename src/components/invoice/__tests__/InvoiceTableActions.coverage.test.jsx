import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { InvoiceTableActions } from '../InvoiceTableActions';

// Mock lucide-react icons with tiny stubs so we can assert on their presence.
vi.mock('lucide-react', () => ({
  MoreHorizontal: (props) => <span data-testid="icon-more" {...props} />,
  Eye: (props) => <span data-testid="icon-eye" {...props} />,
  Edit: (props) => <span data-testid="icon-edit" {...props} />,
}));

// Mock the Radix-based dropdown menu so its content renders inline (no portal /
// open-state gymnastics) and item clicks are exercised directly.
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div data-testid="dropdown-menu">{children}</div>,
  DropdownMenuTrigger: ({ children }) => (
    <div data-testid="dropdown-trigger">{children}</div>
  ),
  DropdownMenuContent: ({ children, align, className }) => (
    <div data-testid="dropdown-content" data-align={align} className={className}>
      {children}
    </div>
  ),
  DropdownMenuItem: ({ children, onClick }) => (
    <button type="button" data-testid="dropdown-item" onClick={onClick}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, className, variant, size }) => (
    <button
      type="button"
      data-testid="trigger-button"
      data-variant={variant}
      data-size={size}
      className={className}
      onClick={onClick}
    >
      {children}
    </button>
  ),
}));

describe('InvoiceTableActions', () => {
  it('always renders the trigger button and View Details item', () => {
    render(<InvoiceTableActions invoice={{ id: 1 }} onView={vi.fn()} onEdit={vi.fn()} />);

    expect(screen.getByTestId('trigger-button')).toBeInTheDocument();
    expect(screen.getByText('Open menu')).toBeInTheDocument();
    expect(screen.getByTestId('icon-more')).toBeInTheDocument();
    expect(screen.getByText('View Details')).toBeInTheDocument();
  });

  it('invokes onView when the View Details item is clicked', () => {
    const onView = vi.fn();
    render(<InvoiceTableActions invoice={{ id: 1 }} onView={onView} onEdit={vi.fn()} />);

    fireEvent.click(screen.getByText('View Details'));
    expect(onView).toHaveBeenCalledTimes(1);
  });

  it('stops propagation when the trigger button is clicked', () => {
    render(<InvoiceTableActions invoice={{ id: 1 }} onView={vi.fn()} onEdit={vi.fn()} />);

    const stopPropagation = vi.fn();
    fireEvent.click(screen.getByTestId('trigger-button'), {
      // fireEvent merges custom props onto the event object.
    });
    // Directly verify stopPropagation handler by dispatching a synthetic-like event.
    const triggerBtn = screen.getByTestId('trigger-button');
    const clickEvent = new MouseEvent('click', { bubbles: true });
    clickEvent.stopPropagation = stopPropagation;
    triggerBtn.dispatchEvent(clickEvent);
    expect(stopPropagation).toHaveBeenCalled();
  });

  it('renders the Edit item when invoice is editable and onEdit is provided', () => {
    const onEdit = vi.fn();
    render(
      <InvoiceTableActions
        invoice={{ id: 1, is_locked: false }}
        onView={vi.fn()}
        onEdit={onEdit}
      />
    );

    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByTestId('icon-edit')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Edit'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('hides the Edit item when invoice is locked (canEditInvoice false)', () => {
    render(
      <InvoiceTableActions
        invoice={{ id: 1, is_locked: true }}
        onView={vi.fn()}
        onEdit={vi.fn()}
      />
    );

    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.getByText('View Details')).toBeInTheDocument();
  });

  it('hides the Edit item when onEdit is not provided even for editable invoice', () => {
    render(<InvoiceTableActions invoice={{ id: 1, is_locked: false }} onView={vi.fn()} />);

    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
  });

  it('hides the Edit item when invoice is null/undefined', () => {
    render(<InvoiceTableActions invoice={null} onView={vi.fn()} onEdit={vi.fn()} />);

    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    expect(screen.getByText('View Details')).toBeInTheDocument();
  });
});
