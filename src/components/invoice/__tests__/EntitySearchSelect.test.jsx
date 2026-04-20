import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  Check: (props) => <svg data-testid="entity-check-icon" {...props} />,
  ChevronsUpDown: (props) => <svg data-testid="entity-chevron-icon" {...props} />,
  Search: (props) => <svg data-testid="entity-search-icon" {...props} />,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open, onOpenChange }) => (
    <div data-testid="entity-popover" data-open={String(open)}>
      {children}
      <button type="button" onClick={() => onOpenChange?.(true)}>
        open-entity-popover
      </button>
      <button type="button" onClick={() => onOpenChange?.(false)}>
        close-entity-popover
      </button>
    </div>
  ),
  PopoverTrigger: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children, className }) => <div className={className}>{children}</div>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

import { EntitySearchSelect } from '../EntitySearchSelect';

describe('EntitySearchSelect', () => {
  const options = [
    { value: 'cust-1', label: 'Acme Corp', keywords: ['finance', 'enterprise'] },
    { value: 'cust-2', label: 'Globex', disabled: true },
    { value: 'cust-3', label: 'Umbrella', keywords: ['health'] },
  ];

  it('renders placeholder state, filters options, selects a value, and resets query on close', () => {
    const onValueChange = vi.fn();

    render(
      <EntitySearchSelect
        value=""
        onValueChange={onValueChange}
        options={options}
        placeholder="Pick customer"
        searchPlaceholder="Search customer"
      />
    );

    expect(screen.getByRole('combobox', { name: '' })).toHaveTextContent('Pick customer');
    expect(screen.getByPlaceholderText('Search customer')).toBeInTheDocument();
    expect(screen.getByTestId('entity-search-icon')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search customer'), {
      target: { value: 'finance' },
    });

    expect(screen.getByRole('button', { name: /Acme Corp/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Umbrella/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Acme Corp/i }));
    expect(onValueChange).toHaveBeenCalledWith('cust-1');
    expect(screen.getByPlaceholderText('Search customer')).toHaveValue('');

    fireEvent.change(screen.getByPlaceholderText('Search customer'), {
      target: { value: 'globex' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'close-entity-popover' }));
    expect(screen.getByPlaceholderText('Search customer')).toHaveValue('');
  });

  it('renders selected label, empty state text, and disabled styling branches', () => {
    render(
      <EntitySearchSelect
        value="cust-2"
        onValueChange={vi.fn()}
        options={options}
        emptyText="Nothing matches"
        disabled
        className="entity-x"
        aria-label="Customer selector"
      />
    );

    const trigger = screen.getByRole('combobox', { name: 'Customer selector' });
    expect(trigger).toHaveTextContent('Globex');
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveClass('entity-x');
    expect(document.querySelector('.pointer-events-none')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search...'), {
      target: { value: 'missing-value' },
    });
    expect(screen.getByText('Nothing matches')).toBeInTheDocument();
  });

  it('allows selection when onValueChange is omitted', () => {
    render(<EntitySearchSelect value="" options={options} />);

    fireEvent.click(screen.getByRole('button', { name: /Acme Corp/i }));
    expect(screen.getByRole('combobox')).toHaveTextContent('Select an option');
  });

  it('keeps query when popover opens and handles nullish option values during filtering', () => {
    render(
      <EntitySearchSelect
        value=""
        options={[
          { value: null, label: null },
          { value: 'good', label: 'Good Option' },
        ]}
        emptyText="No match"
      />
    );

    const input = screen.getByPlaceholderText('Search...');
    fireEvent.change(input, { target: { value: 'zzz' } });
    fireEvent.click(screen.getByRole('button', { name: 'open-entity-popover' }));
    expect(input).toHaveValue('zzz');

    expect(screen.getByText('No match')).toBeInTheDocument();
  });
});
