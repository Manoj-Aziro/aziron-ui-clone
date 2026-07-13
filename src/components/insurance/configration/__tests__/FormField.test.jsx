import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FormField } from '../FormField';

describe('FormField', () => {
  it('renders the label text', () => {
    render(
      <FormField label="Full Name">
        <input />
      </FormField>
    );
    expect(screen.getByText('Full Name')).toBeInTheDocument();
  });

  it('renders children', () => {
    render(
      <FormField label="Email">
        <input data-testid="email-input" />
      </FormField>
    );
    expect(screen.getByTestId('email-input')).toBeInTheDocument();
  });

  it('shows required asterisk when required prop is true', () => {
    render(
      <FormField label="Name" required>
        <input />
      </FormField>
    );
    expect(screen.getByText('*')).toBeInTheDocument();
  });

  it('does not show asterisk when required prop is false', () => {
    render(
      <FormField label="Name">
        <input />
      </FormField>
    );
    expect(screen.queryByText('*')).not.toBeInTheDocument();
  });

  it('renders hint text when provided', () => {
    render(
      <FormField label="Name" hint="Enter your full name">
        <input />
      </FormField>
    );
    expect(screen.getByText('Enter your full name')).toBeInTheDocument();
  });

  it('does not render hint when not provided', () => {
    render(
      <FormField label="Name">
        <input />
      </FormField>
    );
    expect(screen.queryByText('Enter your full name')).not.toBeInTheDocument();
  });

  it('wraps content in a label element', () => {
    render(
      <FormField label="Age">
        <input />
      </FormField>
    );
    expect(screen.getByText('Age').tagName).toBe('LABEL');
  });
});
