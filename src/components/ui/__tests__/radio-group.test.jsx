import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RadioGroup, RadioGroupItem } from '../radio-group';

describe('RadioGroup', () => {
  it('renders radio items and fires change', () => {
    const onValueChange = vi.fn();
    render(
      <RadioGroup defaultValue="a" onValueChange={onValueChange} className="custom">
        <RadioGroupItem value="a" aria-label="a" />
        <RadioGroupItem value="b" aria-label="b" className="item" />
      </RadioGroup>
    );
    const radios = screen.getAllByRole('radio');
    expect(radios.length).toBe(2);
    fireEvent.click(radios[1]);
    expect(onValueChange).toHaveBeenCalledWith('b');
  });

  it('forwards refs', () => {
    const ref = createRef();
    render(
      <RadioGroup ref={ref}>
        <RadioGroupItem value="x" aria-label="x" />
      </RadioGroup>
    );
    expect(ref.current).toBeTruthy();
  });
});
