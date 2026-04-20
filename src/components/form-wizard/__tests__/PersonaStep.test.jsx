import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PersonaStep } from '../PersonaStep';

describe('PersonaStep', () => {
  const onFieldChange = vi.fn();

  const baseProps = {
    values: {
      tone: 'balanced',
      language: 'en',
      responseLength: 'concise',
      audience: '',
    },
    errors: {},
    showValidation: false,
    onFieldChange,
  };

  it('updates tone, language, response length and audience', () => {
    render(<PersonaStep {...baseProps} />);

    fireEvent.change(screen.getByLabelText('Tone'), { target: { value: 'friendly' } });
    fireEvent.change(screen.getByLabelText('Default language'), { target: { value: 'es' } });
    fireEvent.change(screen.getByLabelText('Response length'), { target: { value: 'detailed' } });
    fireEvent.change(screen.getByLabelText('Intended audience'), {
      target: { value: 'Support engineers and account managers' },
    });

    expect(onFieldChange).toHaveBeenCalledWith('tone', 'friendly');
    expect(onFieldChange).toHaveBeenCalledWith('language', 'es');
    expect(onFieldChange).toHaveBeenCalledWith('responseLength', 'detailed');
    expect(onFieldChange).toHaveBeenCalledWith(
      'audience',
      'Support engineers and account managers'
    );
  });

  it('applies validation classes and renders field errors', () => {
    render(
      <PersonaStep
        {...baseProps}
        showValidation
        errors={{
          tone: 'Select a tone',
          language: 'Select a language',
          responseLength: 'Select response length',
          audience: 'Audience is required',
        }}
      />
    );

    expect(screen.getByText('Select a tone')).toBeInTheDocument();
    expect(screen.getByText('Select a language')).toBeInTheDocument();
    expect(screen.getByText('Select response length')).toBeInTheDocument();
    expect(screen.getByText('Audience is required')).toBeInTheDocument();

    expect(screen.getByLabelText('Tone').className).toContain('border-destructive');
    expect(screen.getByLabelText('Default language').className).toContain('border-destructive');
    expect(screen.getByLabelText('Response length').className).toContain('border-destructive');
    expect(screen.getByLabelText('Intended audience')).toHaveAttribute('aria-invalid', 'true');
  });
});
