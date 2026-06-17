import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Input } from '../input';

describe('Input', () => {
  it('renders a plain text input', () => {
    render(<Input type="text" aria-label="name" />);
    expect(screen.getByLabelText('name')).toBeInTheDocument();
  });

  it('renders error styling', () => {
    render(<Input type="text" aria-label="err" isError />);
    expect(screen.getByLabelText('err').className).toContain('border-destructive');
  });

  it('calls onClick for plain inputs without invoking showPicker', () => {
    const onClick = vi.fn();
    render(<Input type="text" aria-label="plain" onClick={onClick} />);
    fireEvent.click(screen.getByLabelText('plain'));
    expect(onClick).toHaveBeenCalled();
  });

  it('renders date picker variant and invokes showPicker on input click', () => {
    const showPicker = vi.fn();
    render(<Input type="date" aria-label="date" />);
    const input = screen.getByLabelText('date');
    input.showPicker = showPicker;
    fireEvent.click(input);
    expect(showPicker).toHaveBeenCalled();
  });

  it('renders month picker variant and invokes showPicker via calendar icon', () => {
    const showPicker = vi.fn();
    const { container } = render(<Input type="month" aria-label="month" />);
    const input = screen.getByLabelText('month');
    input.showPicker = showPicker;
    const iconWrapper = container.querySelector('.absolute');
    fireEvent.click(iconWrapper);
    expect(showPicker).toHaveBeenCalled();
  });

  it('swallows showPicker errors', () => {
    render(<Input type="date" aria-label="boom" />);
    const input = screen.getByLabelText('boom');
    input.showPicker = () => {
      throw new Error('nope');
    };
    expect(() => fireEvent.click(input)).not.toThrow();
  });

  it('respects defaultPrevented from onClick (skips picker)', () => {
    const showPicker = vi.fn();
    const onClick = (e) => e.preventDefault();
    render(<Input type="date" aria-label="prevented" onClick={onClick} />);
    const input = screen.getByLabelText('prevented');
    input.showPicker = showPicker;
    fireEvent.click(input);
    expect(showPicker).not.toHaveBeenCalled();
  });

  it('forwards refs', () => {
    const ref = createRef();
    render(<Input ref={ref} aria-label="ref" />);
    expect(ref.current).toBe(screen.getByLabelText('ref'));
  });
});
