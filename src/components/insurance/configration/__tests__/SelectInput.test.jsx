import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SelectInput } from '../SelectInput';

const options = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'annual', label: 'Annual' },
];

describe('SelectInput', () => {
  it('renders all options', () => {
    render(<SelectInput value="monthly" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByText('Monthly')).toBeInTheDocument();
    expect(screen.getByText('Quarterly')).toBeInTheDocument();
    expect(screen.getByText('Annual')).toBeInTheDocument();
  });

  it('reflects the current value as selected', () => {
    render(<SelectInput value="quarterly" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('combobox')).toHaveValue('quarterly');
  });

  it('calls onChange with the selected value when selection changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SelectInput value="monthly" onChange={onChange} options={options} />);
    await user.selectOptions(screen.getByRole('combobox'), 'annual');
    expect(onChange).toHaveBeenCalledWith('annual');
  });

  it('renders a select element', () => {
    render(<SelectInput value="monthly" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('combobox').tagName).toBe('SELECT');
  });

  it('renders an empty select when options array is empty', () => {
    render(<SelectInput value="" onChange={vi.fn()} options={[]} />);
    expect(screen.getByRole('combobox').options).toHaveLength(0);
  });
});
