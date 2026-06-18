import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PremiumCell from '../PremiumCell';

describe('PremiumCell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders formatted value in read-only mode without edit button', () => {
    render(<PremiumCell value={4852} readOnly onSave={vi.fn()} ariaLabel="Premium" />);
    // formatMatrixPremiumInr(4852) -> ₹4,852
    expect(screen.getByText('₹4,852')).toBeInTheDocument();
    expect(screen.queryByLabelText('Edit premium')).not.toBeInTheDocument();
  });

  it('renders an em dash when value is empty', () => {
    render(<PremiumCell value="" readOnly onSave={vi.fn()} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('renders an em dash when value is null', () => {
    render(<PremiumCell value={null} readOnly onSave={vi.fn()} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows an edit button when not read-only', () => {
    render(<PremiumCell value={1000} onSave={vi.fn()} />);
    expect(screen.getByLabelText('Edit premium')).toBeInTheDocument();
  });

  it('does NOT enter edit mode when double-clicked while read-only', () => {
    const { container } = render(<PremiumCell value={1000} readOnly onSave={vi.fn()} />);
    fireEvent.doubleClick(container.firstChild);
    // still showing the static span, no input
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('enters edit mode via double-click and pre-fills text with the value', () => {
    render(<PremiumCell value={1234} onSave={vi.fn()} ariaLabel="Premium for band" />);
    fireEvent.doubleClick(screen.getByText('₹1,234').closest('div'));
    const input = screen.getByLabelText('Premium for band');
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('1234');
  });

  it('enters edit mode via the edit button (and stops propagation)', () => {
    render(<PremiumCell value={500} onSave={vi.fn()} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('Premium');
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('500');
    // Save and Cancel buttons should now be present
    expect(screen.getByLabelText('Save')).toBeInTheDocument();
    expect(screen.getByLabelText('Cancel')).toBeInTheDocument();
  });

  it('pre-fills empty text when value is empty string on edit', () => {
    render(<PremiumCell value="" onSave={vi.fn()} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    expect(screen.getByLabelText('Premium')).toHaveValue('');
  });

  it('pre-fills empty text when value is null on edit', () => {
    render(<PremiumCell value={null} onSave={vi.fn()} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    expect(screen.getByLabelText('Premium')).toHaveValue('');
  });

  it('focuses and selects the input when editing starts', () => {
    render(<PremiumCell value={777} onSave={vi.fn()} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('Premium');
    expect(document.activeElement).toBe(input);
  });

  it('updates text as the user types', () => {
    render(<PremiumCell value={100} onSave={vi.fn()} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('Premium');
    fireEvent.change(input, { target: { value: '2,500' } });
    expect(input).toHaveValue('2,500');
  });

  it('saves a parsed numeric value via the Save button and exits edit mode', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    fireEvent.change(screen.getByLabelText('Premium'), { target: { value: '₹2,500' } });
    fireEvent.click(screen.getByLabelText('Save'));
    // parseMatrixPremiumInput('₹2,500') -> 2500
    expect(onSave).toHaveBeenCalledWith(2500);
    // exited edit mode
    expect(screen.queryByLabelText('Premium')).not.toBeInTheDocument();
  });

  it('saves an empty string when input is cleared', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    fireEvent.change(screen.getByLabelText('Premium'), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).toHaveBeenCalledWith('');
  });

  it('saves empty when input is non-numeric (parser returns empty)', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    fireEvent.change(screen.getByLabelText('Premium'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByLabelText('Save'));
    expect(onSave).toHaveBeenCalledWith('');
  });

  it('cancels editing via the Cancel button without calling onSave', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    fireEvent.change(screen.getByLabelText('Premium'), { target: { value: '9999' } });
    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Premium')).not.toBeInTheDocument();
  });

  it('saves on Enter keydown', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('Premium');
    fireEvent.change(input, { target: { value: '4321' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSave).toHaveBeenCalledWith(4321);
    expect(screen.queryByLabelText('Premium')).not.toBeInTheDocument();
  });

  it('cancels on Escape keydown', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('Premium');
    fireEvent.change(input, { target: { value: '4321' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Premium')).not.toBeInTheDocument();
  });

  it('ignores other keys without saving or cancelling', () => {
    const onSave = vi.fn();
    render(<PremiumCell value={100} onSave={onSave} ariaLabel="Premium" />);
    fireEvent.click(screen.getByLabelText('Edit premium'));
    const input = screen.getByLabelText('Premium');
    fireEvent.keyDown(input, { key: 'a' });
    expect(onSave).not.toHaveBeenCalled();
    // still in edit mode
    expect(screen.getByLabelText('Premium')).toBeInTheDocument();
  });
});
