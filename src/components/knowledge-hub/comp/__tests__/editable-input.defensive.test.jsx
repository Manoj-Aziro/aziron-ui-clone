import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Mock RHF so register() returns handlers that are NOT functions, exercising the
// defensive `typeof ... === 'function'` false-branches in EditableInput.
vi.mock('react-hook-form', () => ({
  useFormContext: () => ({
    register: () => ({
      ref: vi.fn(),
      onBlur: undefined,
      onChange: undefined,
      onKeyDown: undefined,
      name: 'name',
    }),
    formState: { errors: {} },
  }),
}));

vi.mock('../../hooks/use-click-outside-editing', () => ({
  useClickOutsideEditing: vi.fn(),
}));

vi.mock('../../utils/edit-modal', () => ({
  handleKeyDown: vi.fn(),
}));

import EditableInput from '../editable-input';

describe('EditableInput (defensive non-function register handlers)', () => {
  it('does not throw when RHF handlers are missing', () => {
    render(<EditableInput id="ei-def" name="name" />);

    const input = screen.getByLabelText('name');
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: 'x' } });
    fireEvent.blur(input);
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(input).toBeInTheDocument();
  });
});
