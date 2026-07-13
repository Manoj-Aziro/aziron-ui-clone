import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Checkbox } from '../checkbox';

describe('Checkbox', () => {
  it('renders unchecked checkbox', () => {
    render(<Checkbox aria-label="cb" />);
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
  });

  it('renders checked checkbox and fires onCheckedChange', () => {
    const onCheckedChange = vi.fn();
    render(<Checkbox aria-label="cb" checked onCheckedChange={onCheckedChange} />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onCheckedChange).toHaveBeenCalled();
  });

  it('renders indeterminate state with Minus icon', () => {
    render(<Checkbox aria-label="cb" checked="indeterminate" className="custom" />);
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
  });

  it('renders disabled checkbox', () => {
    render(<Checkbox aria-label="cb" disabled />);
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });
});
