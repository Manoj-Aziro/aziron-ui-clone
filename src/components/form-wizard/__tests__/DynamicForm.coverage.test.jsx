import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useForm } from 'react-hook-form';
import { DynamicForm } from '../DynamicForm';

// Wrapper that provides a real react-hook-form instance to DynamicForm.
function FormHarness({ defaultValues = {}, ...props }) {
  const form = useForm({ defaultValues });
  return <DynamicForm {...props} form={form} />;
}

describe('DynamicForm', () => {
  it('returns null when x-preconfigured is falsy', () => {
    const { container } = render(
      <FormHarness label="api_key" valObj={{ type: 'string' }} />
    );
    expect(container.querySelector('section')).toBeNull();
  });

  it('renders a string input field (preconfigured, not required)', () => {
    render(
      <FormHarness
        label="api_key"
        valObj={{
          type: 'string',
          description: 'Your secret API key',
          'x-preconfigured': true,
        }}
      />
    );

    // Label is formatted from the raw label.
    expect(screen.getByText('Api Key')).toBeInTheDocument();
    // Description is rendered.
    expect(screen.getByText('Your secret API key')).toBeInTheDocument();
    // No required asterisk.
    expect(screen.queryByText('*')).toBeNull();

    const input = document.querySelector('input[name="api_key"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('type', 'text');
  });

  it('marks required fields with an asterisk and registers with rules', () => {
    render(
      <FormHarness
        label="user_name"
        required={['user_name']}
        valObj={{ type: 'string', 'x-preconfigured': true }}
      />
    );

    expect(screen.getByText('User Name')).toBeInTheDocument();
    expect(screen.getByText('*')).toBeInTheDocument();
    expect(document.querySelector('input[name="user_name"]')).toBeInTheDocument();
  });

  it('maps integer type to a number input', () => {
    render(
      <FormHarness
        label="max_tokens"
        valObj={{ type: 'integer', 'x-preconfigured': true }}
      />
    );

    const input = document.querySelector('input[name="max_tokens"]');
    expect(input).toHaveAttribute('type', 'number');
  });

  it('renders a boolean switch as a checkbox input', () => {
    render(
      <FormHarness
        label="enabled"
        valObj={{ type: 'boolean', 'x-preconfigured': true }}
      />
    );

    const input = document.querySelector('input[name="enabled"]');
    expect(input).toHaveAttribute('type', 'checkbox');
    // Switch markup (sr-only peer) is present.
    expect(input).toHaveClass('sr-only');
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('falls back to a string input for unknown types', () => {
    render(
      <FormHarness
        label="mystery"
        valObj={{ type: 'somethingWeird', 'x-preconfigured': true }}
      />
    );

    const input = document.querySelector('input[name="mystery"]');
    expect(input).toHaveAttribute('type', 'text');
  });

  it('renders a select (enum) field with all options and a default value', async () => {
    render(
      <FormHarness
        defaultValues={{ region: 'us-east' }}
        label="region"
        valObj={{
          type: 'string',
          enum: ['us-east', 'us-west', 'eu-central'],
          default: 'us-east',
          'x-preconfigured': true,
        }}
      />
    );

    expect(screen.getByText('Region')).toBeInTheDocument();
    // The custom select trigger is a button reflecting the default value.
    const trigger = screen.getByRole('button', { name: 'us-east' });
    expect(trigger).toBeInTheDocument();

    // Open the dropdown to render the options.
    fireEvent.click(trigger);
    expect(screen.getByText('us-west')).toBeInTheDocument();
    expect(screen.getByText('eu-central')).toBeInTheDocument();

    // Selecting an option updates the field.
    fireEvent.click(screen.getByText('eu-central'));
  });

  it('treats an empty enum array like a plain field (registers it)', () => {
    render(
      <FormHarness
        label="empty_enum"
        valObj={{ type: 'string', enum: [], 'x-preconfigured': true }}
      />
    );

    // enum length 0 -> Slot stays string, field registered as an input.
    expect(document.querySelector('input[name="empty_enum"]')).toBeInTheDocument();
  });
});

describe('DynamicForm error states', () => {
  // Provide a form-like object with injected formState errors so we can hit the
  // error-message branches inside SelComp / InputComp / SwitchComp without
  // running the full validation flow.
  function buildFakeForm(name, message, { withControl = true } = {}) {
    return {
      register: vi.fn(() => ({ name, onChange: vi.fn(), onBlur: vi.fn(), ref: vi.fn() })),
      formState: { errors: { [name]: { message } } },
      control: withControl
        ? {
            register: vi.fn(),
            unregister: vi.fn(),
            getFieldState: vi.fn(() => ({})),
            _names: { array: new Set(), mount: new Set(), unMount: new Set(), watch: new Set() },
            _subjects: {
              array: { subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })) },
              state: { subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })) },
              values: { subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })) },
            },
            _getWatch: vi.fn(),
            _formValues: {},
            _defaultValues: {},
            _removeUnmounted: vi.fn(),
            _updateValid: vi.fn(),
            _options: {},
            _proxyFormState: {},
            register: vi.fn(() => ({})),
          }
        : undefined,
    };
  }

  it('shows the error message for a text input field', () => {
    const form = buildFakeForm('api_key', 'Api Key is required');
    render(
      <DynamicForm
        label="api_key"
        required={['api_key']}
        valObj={{ type: 'string', 'x-preconfigured': true }}
        form={form}
      />
    );
    expect(screen.getByText('Api Key is required')).toBeInTheDocument();
  });

  it('shows the error message for a boolean switch field', () => {
    const form = buildFakeForm('enabled', 'Enabled is required');
    render(
      <DynamicForm
        label="enabled"
        required={['enabled']}
        valObj={{ type: 'boolean', 'x-preconfigured': true }}
        form={form}
      />
    );
    expect(screen.getByText('Enabled is required')).toBeInTheDocument();
    const input = document.querySelector('input[name="enabled"]');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'enabled-error');
  });

  it('renders nothing for a select field when control is missing', () => {
    // SelComp early-returns null when control is undefined.
    const form = {
      register: vi.fn(() => ({})),
      formState: { errors: {} },
      control: undefined,
    };
    render(
      <DynamicForm
        label="region"
        valObj={{
          type: 'string',
          enum: ['a', 'b'],
          'x-preconfigured': true,
        }}
        form={form}
      />
    );
    // The label still renders but the select trigger does not.
    expect(screen.getByText('Region')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
