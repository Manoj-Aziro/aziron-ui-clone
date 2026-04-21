import { fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import EditableTextarea from '../editable-textarea';

const renderWithForm = (ui) => {
  const Wrapper = ({ children }) => {
    const methods = useForm({ defaultValues: { description: 'Initial description' } });
    return <FormProvider {...methods}>{children}</FormProvider>;
  };
  return render(ui, { wrapper: Wrapper });
};

describe('EditableTextarea', () => {
  it('starts read-only and toggles editable on click', () => {
    renderWithForm(<EditableTextarea id="editable-textarea" name="description" />);

    const textarea = screen.getByLabelText('description');
    expect(textarea).toHaveAttribute('readonly');

    fireEvent.click(textarea);
    expect(textarea).not.toHaveAttribute('readonly');
  });

  it('handles Tab key by ending editing and calls custom onKeyDown', () => {
    const onKeyDown = vi.fn();

    renderWithForm(
      <EditableTextarea id="editable-textarea-2" name="description" onKeyDown={onKeyDown} />
    );

    const textarea = screen.getByLabelText('description');
    fireEvent.click(textarea);
    fireEvent.keyDown(textarea, { key: 'Tab' });

    expect(onKeyDown).toHaveBeenCalled();
    expect(textarea).toHaveAttribute('readonly');
  });
});
