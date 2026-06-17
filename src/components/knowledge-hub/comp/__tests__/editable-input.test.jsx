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

  it('displays an external error and marks the field invalid', () => {
    renderWithForm(
      <EditableInput
        id="editable-input-3"
        name="name"
        error={{ message: 'Name is required' }}
      />
    );

    const input = screen.getByLabelText('name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Name is required')).toBeInTheDocument();
  });

  it('fires blur and a non-Enter key without closing editing', () => {
    const onKeyDown = vi.fn();
    renderWithForm(
      <EditableInput id="editable-input-4" name="name" onKeyDown={onKeyDown} />
    );

    const input = screen.getByLabelText('name');
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'a' });
    fireEvent.blur(input);

    expect(onKeyDown).toHaveBeenCalled();
    expect(input).not.toHaveAttribute('readonly');
  });
});
