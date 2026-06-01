import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { TextInput } from '../TextInput';

describe('TextInput', () => {
  it('renders an input element', () => {
    render(<TextInput value="" onChange={vi.fn()} />);
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('displays the provided value', () => {
    render(<TextInput value="John Doe" onChange={vi.fn()} />);
    expect(screen.getByRole('textbox')).toHaveValue('John Doe');
  });

  it('shows placeholder text', () => {
    render(<TextInput value="" onChange={vi.fn()} placeholder="Enter name" />);
    expect(screen.getByPlaceholderText('Enter name')).toBeInTheDocument();
  });

  it('calls onChange with the new value when user types', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextInput value="" onChange={onChange} />);
    await user.type(screen.getByRole('textbox'), 'A');
    expect(onChange).toHaveBeenCalledWith('A');
  });

  it('is disabled when disabled prop is true', () => {
    render(<TextInput value="" onChange={vi.fn()} disabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('renders as number input when type is number', () => {
    render(<TextInput value="" onChange={vi.fn()} type="number" />);
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
  });

  it('defaults to text type', () => {
    render(<TextInput value="" onChange={vi.fn()} />);
    expect(screen.getByRole('textbox')).toHaveAttribute('type', 'text');
  });
});
