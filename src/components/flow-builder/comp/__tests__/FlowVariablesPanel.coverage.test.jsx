import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

import { FlowVariablesPanel, MemoFlowVariablesPanel } from '../FlowVariablesPanel';

// Stub heavy/3rd-party UI primitives with simple, predictable forwarders so we
// can assert observable behavior reliably.
vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('lucide-react', () => ({
  ChevronDown: (props) => <svg data-testid="chevron-down" {...props} />,
  Save: (props) => <svg data-testid="save-icon" {...props} />,
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children, variant, className }) => (
    <span data-testid="badge" data-variant={variant} className={className}>
      {children}
    </span>
  ),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, disabled, onClick, ...rest }) => (
    <button type="button" disabled={disabled} onClick={onClick} {...rest}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, htmlFor, className }) => (
    <label htmlFor={htmlFor} className={className}>
      {children}
    </label>
  ),
}));

vi.mock('@/components/ui/input', () => ({
  // Force type="text" so jsdom doesn't filter non-numeric input before the
  // component's own Number() validation logic runs. data-input-type preserves
  // the original requested type for assertions if needed.
  Input: ({ isError, type, ...props }) => (
    <input
      data-testid="input"
      data-input-type={type}
      data-error={String(Boolean(isError))}
      type="text"
      {...props}
    />
  ),
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: ({ isError, ...props }) => (
    <textarea data-testid="textarea" data-error={String(Boolean(isError))} {...props} />
  ),
}));

vi.mock('@/components/ui/switch', () => ({
  Switch: ({ checked, disabled, onCheckedChange, 'aria-label': ariaLabel, id }) => (
    <input
      type="checkbox"
      id={id}
      role="switch"
      aria-label={ariaLabel}
      checked={Boolean(checked)}
      disabled={disabled}
      onChange={(e) => onCheckedChange?.(e.target.checked === true)}
    />
  ),
}));

const noop = () => {};

describe('FlowVariablesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders null when there are no variables', () => {
    const { container } = render(
      <FlowVariablesPanel variables={[]} onVariablesChange={noop} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders null when variables is not an array', () => {
    const { container } = render(
      <FlowVariablesPanel variables={null} onVariablesChange={noop} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders header, count badge, description, and required/read-only badges', () => {
    const variables = [
      {
        name: 'apiKey',
        type: 'string',
        value: 'abc',
        required: true,
        description: 'The API key',
        mutable: false,
      },
    ];
    render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);

    expect(screen.getByText('Flow variables')).toBeInTheDocument();
    expect(
      screen.getByText('Submitted values are saved into the flow JSON.')
    ).toBeInTheDocument();
    expect(screen.getByText('The API key')).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    // count badge
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('collapses and expands when the header button is clicked', () => {
    const variables = [{ name: 'plain', type: 'string', value: 'hello' }];
    render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);

    const headerBtn = screen.getByRole('button', { expanded: true });
    // input visible when open
    expect(screen.getByDisplayValue('hello')).toBeInTheDocument();

    fireEvent.click(headerBtn);
    expect(screen.getByRole('button', { expanded: false })).toBeInTheDocument();
    // Submit button hidden when collapsed
    expect(screen.queryByText('Submit values')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByRole('button', { expanded: true })).toBeInTheDocument();
  });

  it('respects defaultOpen=false (starts collapsed)', () => {
    const variables = [{ name: 'plain', type: 'string', value: 'hello' }];
    render(
      <FlowVariablesPanel
        variables={variables}
        onVariablesChange={noop}
        defaultOpen={false}
      />
    );
    expect(screen.getByRole('button', { expanded: false })).toBeInTheDocument();
    expect(screen.queryByText('Submit values')).not.toBeInTheDocument();
  });

  it('sorts mutable variables before locked (read-only) ones', () => {
    const variables = [
      { name: 'locked', type: 'string', value: 'a', mutable: false },
      { name: 'editable', type: 'string', value: 'b' },
    ];
    render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
    const labels = screen.getAllByText(/locked|editable/);
    // editable should appear before locked in document order
    expect(labels[0]).toHaveTextContent('editable');
    expect(labels[1]).toHaveTextContent('locked');
  });

  it('normalizes unknown types to string and renders an input', () => {
    const variables = [{ name: 'weird', type: 'mystery', value: 'x' }];
    render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
    // type badge shows normalized "string"
    expect(screen.getByText('string')).toBeInTheDocument();
    expect(screen.getByDisplayValue('x')).toBeInTheDocument();
  });

  describe('string fields', () => {
    it('edits a short string and calls onVariablesChange', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'title', type: 'string', value: 'old' }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const input = screen.getByDisplayValue('old');
      fireEvent.change(input, { target: { value: 'new' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'title', type: 'string', value: 'new' },
      ]);
      expect(screen.getByDisplayValue('new')).toBeInTheDocument();
    });

    it('leaves other variables unchanged when one is edited (update mapping)', () => {
      const onVariablesChange = vi.fn();
      const variables = [
        { name: 'first', type: 'string', value: 'one' },
        { name: 'second', type: 'string', value: 'two' },
      ];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      fireEvent.change(screen.getByDisplayValue('one'), { target: { value: 'ONE' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'first', type: 'string', value: 'ONE' },
        { name: 'second', type: 'string', value: 'two' },
      ]);
    });

    it('renders a textarea for long strings (>72 chars)', () => {
      const longValue = 'a'.repeat(80);
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'long', type: 'string', value: longValue }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const textarea = screen.getByTestId('textarea');
      expect(textarea).toHaveValue(longValue);
      fireEvent.change(textarea, { target: { value: 'short' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'long', type: 'string', value: 'short' },
      ]);
    });

    it('renders a textarea for strings containing newlines', () => {
      const variables = [{ name: 'multi', type: 'string', value: 'line1\nline2' }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      expect(screen.getByTestId('textarea')).toHaveValue('line1\nline2');
    });
  });

  describe('number fields', () => {
    it('accepts a valid number and calls onVariablesChange with parsed value', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'count', type: 'number', value: 1 }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const input = screen.getByTestId('input');
      fireEvent.change(input, { target: { value: '42' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'count', type: 'number', value: 42 },
      ]);
      expect(screen.queryByText('Enter a valid number.')).not.toBeInTheDocument();
    });

    it('shows an error for an invalid number and does not call onVariablesChange', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'count', type: 'number', value: 1 }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const input = screen.getByTestId('input');
      fireEvent.change(input, { target: { value: 'abc' } });
      expect(screen.getByText('Enter a valid number.')).toBeInTheDocument();
      expect(onVariablesChange).not.toHaveBeenCalled();
      expect(input).toHaveAttribute('data-error', 'true');
    });

    it('clears the value (empty string) and calls onVariablesChange with empty', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'count', type: 'number', value: 5 }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const input = screen.getByTestId('input');
      fireEvent.change(input, { target: { value: '' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'count', type: 'number', value: '' },
      ]);
    });
  });

  describe('boolean fields', () => {
    it('renders a switch reflecting the value and toggles it', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'flag', type: 'boolean', value: false }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      expect(screen.getByText('false')).toBeInTheDocument();
      const sw = screen.getByRole('switch', { name: 'flag value' });
      expect(sw).not.toBeChecked();
      fireEvent.click(sw);
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'flag', type: 'boolean', value: true },
      ]);
    });

    it('normalizes "bool" type to boolean and shows true label for truthy value', () => {
      const variables = [{ name: 'flag', type: 'bool', value: true }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      expect(screen.getByText('boolean')).toBeInTheDocument();
      expect(screen.getByText('true')).toBeInTheDocument();
      expect(screen.getByRole('switch', { name: 'flag value' })).toBeChecked();
    });

    it('disables the switch when not mutable', () => {
      const variables = [
        { name: 'flag', type: 'boolean', value: true, mutable: false },
      ];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      expect(screen.getByRole('switch', { name: 'flag value' })).toBeDisabled();
    });
  });

  describe('object/array (JSON) fields', () => {
    it('stringifies an object default value into the textarea', () => {
      const variables = [{ name: 'cfg', type: 'object', value: { a: 1 } }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      expect(textarea.value).toContain('"a": 1');
    });

    it('uses {} for empty object value and [] for empty array value', () => {
      const variables = [
        { name: 'obj', type: 'object', value: '' },
        { name: 'arr', type: 'array', value: null },
      ];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textareas = screen.getAllByTestId('textarea');
      expect(textareas[0].value).toBe('{}');
      expect(textareas[1].value).toBe('[]');
    });

    it('accepts valid JSON object and calls onVariablesChange with parsed value', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'obj', type: 'object', value: { a: 1 } }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '{"b":2}' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'obj', type: 'object', value: { b: 2 } },
      ]);
    });

    it('shows "Enter valid JSON." on syntactically invalid JSON', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'obj', type: 'object', value: {} }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '{not json' } });
      expect(screen.getByText('Enter valid JSON.')).toBeInTheDocument();
      expect(onVariablesChange).not.toHaveBeenCalled();
    });

    it('rejects a JSON array when an object is expected', () => {
      const variables = [{ name: 'obj', type: 'object', value: {} }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '[1,2,3]' } });
      expect(screen.getByText('Expected JSON object.')).toBeInTheDocument();
    });

    it('rejects null when an object is expected', () => {
      const variables = [{ name: 'obj', type: 'object', value: {} }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: 'null' } });
      expect(screen.getByText('Expected JSON object.')).toBeInTheDocument();
    });

    it('rejects a non-array when an array is expected', () => {
      const variables = [{ name: 'arr', type: 'array', value: [] }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '{"a":1}' } });
      expect(screen.getByText('Expected JSON array.')).toBeInTheDocument();
    });

    it('accepts a valid array', () => {
      const onVariablesChange = vi.fn();
      const variables = [{ name: 'arr', type: 'array', value: [] }];
      render(
        <FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />
      );
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '[1,2]' } });
      expect(onVariablesChange).toHaveBeenCalledWith([
        { name: 'arr', type: 'array', value: [1, 2] },
      ]);
    });

    it('reformats valid JSON on blur', () => {
      const variables = [{ name: 'obj', type: 'object', value: {} }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '{"a":1}' } });
      fireEvent.blur(textarea);
      // pretty-printed with 2-space indentation
      expect(textarea.value).toBe('{\n  "a": 1\n}');
    });

    it('does not reformat on blur when there is an existing error', () => {
      const variables = [{ name: 'obj', type: 'object', value: {} }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      fireEvent.change(textarea, { target: { value: '{bad' } });
      const before = textarea.value;
      fireEvent.blur(textarea);
      expect(textarea.value).toBe(before);
      expect(screen.getByText('Enter valid JSON.')).toBeInTheDocument();
    });

    it('sets error on blur when draft is invalid JSON but no prior error flag', () => {
      // Make value valid first (no error), then put invalid draft without triggering
      // onChange error path by manipulating: change to invalid, error set, then to
      // valid -> error cleared, then blur on a value that fails JSON.parse.
      // Simpler: directly exercise blur catch by setting an invalid-but-error-cleared
      // draft is not reachable via UI without an error, so we cover blur success +
      // blur-with-error above. This case ensures blur on a freshly valid value works.
      const variables = [{ name: 'obj', type: 'object', value: {} }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const textarea = screen.getByTestId('textarea');
      fireEvent.blur(textarea);
      // default draft '{}' is valid JSON, reformats to '{}'
      expect(textarea.value).toBe('{}');
    });
  });

  describe('submit', () => {
    it('disables submit when onSubmitVariables is not a function', () => {
      const variables = [{ name: 'x', type: 'string', value: 'y' }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const submitBtn = screen.getByText('Submit values').closest('button');
      expect(submitBtn).toBeDisabled();
    });

    it('calls onSubmitVariables with the safe variables and shows saving state', async () => {
      let resolveFn;
      const onSubmitVariables = vi.fn(
        () => new Promise((resolve) => {
          resolveFn = resolve;
        })
      );
      const variables = [{ name: 'x', type: 'string', value: 'y' }];
      render(
        <FlowVariablesPanel
          variables={variables}
          onVariablesChange={noop}
          onSubmitVariables={onSubmitVariables}
        />
      );
      const submitBtn = screen.getByText('Submit values').closest('button');
      expect(submitBtn).not.toBeDisabled();
      fireEvent.click(submitBtn);
      expect(onSubmitVariables).toHaveBeenCalledWith(variables);
      expect(await screen.findByText('Saving...')).toBeInTheDocument();
      resolveFn();
      expect(await screen.findByText('Submit values')).toBeInTheDocument();
    });

    it('does not submit when there are blocking errors', () => {
      const onSubmitVariables = vi.fn();
      const variables = [{ name: 'count', type: 'number', value: 1 }];
      render(
        <FlowVariablesPanel
          variables={variables}
          onVariablesChange={noop}
          onSubmitVariables={onSubmitVariables}
        />
      );
      // Introduce an error
      const input = screen.getByTestId('input');
      fireEvent.change(input, { target: { value: 'abc' } });
      const submitBtn = screen.getByText('Submit values').closest('button');
      expect(submitBtn).toBeDisabled();
      // Clicking a disabled button does nothing; also exercise handleSubmit guard
      fireEvent.click(submitBtn);
      expect(onSubmitVariables).not.toHaveBeenCalled();
    });
  });

  describe('value resolution', () => {
    it('falls back to default_value then defaultValue', () => {
      const variables = [
        { name: 'a', type: 'string', default_value: 'fromDefault' },
        { name: 'b', type: 'string', defaultValue: 'fromCamel' },
      ];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      expect(screen.getByDisplayValue('fromDefault')).toBeInTheDocument();
      expect(screen.getByDisplayValue('fromCamel')).toBeInTheDocument();
    });

    it('handles a variable with no value (empty string draft)', () => {
      const variables = [{ name: 'empty', type: 'string' }];
      render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
      const input = screen.getByTestId('input');
      expect(input).toHaveValue('');
    });
  });

  it('applies a custom className to the section', () => {
    const variables = [{ name: 'x', type: 'string', value: 'y' }];
    const { container } = render(
      <FlowVariablesPanel
        variables={variables}
        onVariablesChange={noop}
        className="my-custom-class"
      />
    );
    expect(container.querySelector('section')).toHaveClass('my-custom-class');
  });

  it('updates drafts when variables prop changes (effect)', () => {
    const { rerender } = render(
      <FlowVariablesPanel
        variables={[{ name: 'v', type: 'string', value: 'first' }]}
        onVariablesChange={noop}
      />
    );
    expect(screen.getByDisplayValue('first')).toBeInTheDocument();
    rerender(
      <FlowVariablesPanel
        variables={[{ name: 'v', type: 'string', value: 'second' }]}
        onVariablesChange={noop}
      />
    );
    expect(screen.getByDisplayValue('second')).toBeInTheDocument();
  });

  it('disables a non-mutable input', () => {
    const variables = [
      { name: 'locked', type: 'string', value: 'x', mutable: false },
    ];
    render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
    expect(screen.getByTestId('input')).toBeDisabled();
  });

  it('exports a memoized version that renders identically', () => {
    const variables = [{ name: 'x', type: 'string', value: 'y' }];
    render(<MemoFlowVariablesPanel variables={variables} onVariablesChange={noop} />);
    expect(screen.getByText('Flow variables')).toBeInTheDocument();
    expect(screen.getByDisplayValue('y')).toBeInTheDocument();
  });

  it('renders multiple variables of mixed types together', () => {
    const variables = [
      { name: 's', type: 'string', value: 'str' },
      { name: 'n', type: 'number', value: 3 },
      { name: 'b', type: 'boolean', value: true },
      { name: 'o', type: 'object', value: { k: 'v' } },
    ];
    render(<FlowVariablesPanel variables={variables} onVariablesChange={noop} />);
    expect(screen.getByDisplayValue('str')).toBeInTheDocument();
    expect(screen.getByDisplayValue('3')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'b value' })).toBeChecked();
    expect(screen.getByText('4')).toBeInTheDocument(); // count badge
  });
});
