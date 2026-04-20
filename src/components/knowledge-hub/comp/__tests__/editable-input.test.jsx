import { fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import EditableInput from '../editable-input';

const renderWithForm = (ui) => {
  const Wrapper = ({ children }) => {
    const methods = useForm({ defaultValues: { name: 'Hub Name' } });
    return <FormProvider {...methods}>{children}</FormProvider>;
  };
  return render(ui, { wrapper: Wrapper });
};

describe('EditableInput', () => {
  it('starts read-only and toggles editable on click', () => {
    renderWithForm(<EditableInput id="editable-input" name="name" />);

    const input = screen.getByLabelText('name');
    expect(input).toHaveAttribute('readonly');

    fireEvent.click(input);
    expect(input).not.toHaveAttribute('readonly');
  });

  it('calls custom onChange and handles Enter key editing close', () => {
    const onChange = vi.fn();
    renderWithForm(<EditableInput id="editable-input-2" name="name" onChange={onChange} />);

    const input = screen.getByLabelText('name');
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: 'Updated Name' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChange).toHaveBeenCalled();
  });
});
