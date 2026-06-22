import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from '../button';
import { Textarea } from '../textarea';

describe('ref forwarding', () => {
  it('forwards refs through Button', () => {
    const ref = createRef();

    render(<Button ref={ref}>Click me</Button>);

    expect(ref.current).toBe(screen.getByRole('button', { name: 'Click me' }));
  });

  it('forwards refs through Textarea', () => {
    const ref = createRef();

    render(<Textarea ref={ref} aria-label="Notes" />);

    expect(ref.current).toBe(screen.getByRole('textbox', { name: 'Notes' }));
  });
});
