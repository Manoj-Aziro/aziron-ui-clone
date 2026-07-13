import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { GeneralInfoStep } from '../GeneralInfoStep';

describe('GeneralInfoStep', () => {
  const onFieldChange = vi.fn();

  const baseProps = {
    values: { name: '', tagline: '', description: '' },
    errors: {},
    showValidation: false,
    onFieldChange,
  };

  it('renders fallbacks and updates all fields', () => {
    render(<GeneralInfoStep {...baseProps} />);

    fireEvent.change(screen.getByLabelText('Agent name'), { target: { value: 'Agent One' } });
    fireEvent.change(screen.getByLabelText('Tagline'), { target: { value: 'Fast helper' } });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Handles requests quickly.' },
    });

    expect(onFieldChange).toHaveBeenCalledWith('name', 'Agent One');
    expect(onFieldChange).toHaveBeenCalledWith('tagline', 'Fast helper');
    expect(onFieldChange).toHaveBeenCalledWith('description', 'Handles requests quickly.');

    expect(
      screen.getByText('Give your agent a memorable, action-oriented name.')
    ).toBeInTheDocument();
  });

  it('shows validation messages and aria-invalid states when enabled', () => {
    render(
      <GeneralInfoStep
        {...baseProps}
        showValidation
        errors={{
          name: 'Name is required',
          tagline: 'Tagline is required',
          description: 'Description is required',
        }}
      />
    );

    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Tagline is required')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();

    expect(screen.getByLabelText('Agent name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Tagline')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Description')).toHaveAttribute('aria-invalid', 'true');
  });
});
