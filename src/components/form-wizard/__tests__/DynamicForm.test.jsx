import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useForm } from 'react-hook-form';
import { DynamicForm } from '../DynamicForm';

// Helper wrapper that builds a real react-hook-form instance and renders DynamicForm.
function Harness({ label, valObj, required, withErrors = false }) {
  const form = useForm({ mode: 'all', defaultValues: { [label]: '' } });

  // Optionally inject an error so the error-message branches render.
  if (withErrors) {
    form.formState.errors[label] = { message: `${label} error` };
  }

  return <DynamicForm label={label} valObj={valObj} required={required} form={form} />;
}

describe('DynamicForm', () => {
  it('returns null when field is not x-preconfigured', () => {
    const { container } = render(
      <Harness label="hidden_field" valObj={{ type: 'string', 'x-preconfigured': false }} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a string input field with description', () => {
    render(
      <Harness
        label="api_key"
        valObj={{
          type: 'string',
          description: 'Your API key',
          'x-preconfigured': true,
        }}
      />
    );

    expect(screen.getByText('Api Key')).toBeInTheDocument();
    expect(screen.getByText('Your API key')).toBeInTheDocument();
  });

  it('marks a required field with an asterisk', () => {
    render(
      <Harness
        label="api_key"
        required={['api_key']}
        valObj={{ type: 'string', 'x-preconfigured': true }}
      />
    );

    expect(screen.getByText('Api Key')).toBeInTheDocument();
    expect(screen.getByText('*')).toBeInTheDocument();
  });

  it('renders a number input for integer type', () => {
    const { container } = render(
      <Harness label="max_results" valObj={{ type: 'integer', 'x-preconfigured': true }} />
    );

    const input = container.querySelector('input[name="max_results"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('type', 'number');
  });

  it('renders a checkbox/switch input for boolean type', () => {
    const { container } = render(
      <Harness label="verbose" valObj={{ type: 'boolean', 'x-preconfigured': true }} />
    );

    const input = container.querySelector('input[name="verbose"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('type', 'checkbox');
  });

  it('renders a select dropdown for enum fields', () => {
    render(
      <Harness
        label="mode"
        valObj={{
          type: 'string',
          enum: ['fast', 'slow'],
          'x-preconfigured': true,
        }}
      />
    );

    expect(screen.getByText('Mode')).toBeInTheDocument();
    expect(screen.getByText('Select an option')).toBeInTheDocument();
  });

  it('renders a required enum field with an asterisk', () => {
    render(
      <Harness
        label="mode"
        required={['mode']}
        valObj={{
          type: 'string',
          enum: ['fast', 'slow'],
          'x-preconfigured': true,
        }}
      />
    );

    expect(screen.getByText('*')).toBeInTheDocument();
  });

  it('renders input error message when formState has an error', () => {
    render(
      <Harness
        label="api_key"
        valObj={{ type: 'string', 'x-preconfigured': true }}
        withErrors
      />
    );

    expect(screen.getByText('api_key error')).toBeInTheDocument();
  });

  it('renders switch error message when formState has an error', () => {
    render(
      <Harness
        label="verbose"
        valObj={{ type: 'boolean', 'x-preconfigured': true }}
        withErrors
      />
    );

    expect(screen.getByText('verbose error')).toBeInTheDocument();
  });

  it('renders enum error message when formState has an error', () => {
    render(
      <Harness
        label="mode"
        valObj={{ type: 'string', enum: ['fast', 'slow'], 'x-preconfigured': true }}
        withErrors
      />
    );

    expect(screen.getByText('mode error')).toBeInTheDocument();
  });

  it('renders nothing for a select when no control is available', () => {
    // Pass a form without control to hit the SelComp early-return branch.
    const { container } = render(
      <DynamicForm
        label="mode"
        valObj={{ type: 'string', enum: ['a', 'b'], 'x-preconfigured': true }}
        required={[]}
        form={{ register: () => ({}), formState: { errors: {} }, control: undefined }}
      />
    );

    // The label still renders, but the Select itself returns null.
    expect(container.querySelector('section')).toBeInTheDocument();
  });

  it('falls back to string field for unknown types', () => {
    const { container } = render(
      <Harness label="weird" valObj={{ type: 'unknown-type', 'x-preconfigured': true }} />
    );

    const input = container.querySelector('input[name="weird"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('type', 'text');
  });
});
