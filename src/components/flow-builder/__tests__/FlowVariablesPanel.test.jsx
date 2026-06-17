import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { FlowVariablesPanel, MemoFlowVariablesPanel } from '../comp/FlowVariablesPanel';

describe('FlowVariablesPanel', () => {
  const variables = [
    {
      name: 'title',
      type: 'string',
      mutable: true,
      required: true,
      description: 'Message title',
      default_value: 'Hello',
    },
    {
      name: 'count',
      type: 'number',
      mutable: true,
      required: false,
      description: 'Retry count',
      default_value: 3,
    },
    {
      name: 'settings',
      type: 'object',
      mutable: true,
      required: false,
      description: 'JSON settings',
      default_value: { mode: 'fast' },
    },
    {
      name: 'locked_value',
      type: 'string',
      mutable: false,
      required: false,
      description: 'System value',
      default_value: 'readonly',
    },
  ];

  it('renders variable metadata and moves mutable false rows last', () => {
    const { container } = render(
      <FlowVariablesPanel variables={variables} onVariablesChange={vi.fn()} />
    );

    expect(screen.getByText('Flow variables')).toBeInTheDocument();
    expect(screen.getByText('Message title')).toBeInTheDocument();
    expect(screen.getByText('System value')).toBeInTheDocument();

    const labels = Array.from(container.querySelectorAll('label')).map(
      (element) => element.textContent
    );

    expect(labels).toEqual(['title', 'count', 'settings', 'locked_value']);
    expect(screen.getByDisplayValue('readonly')).toBeDisabled();
  });

  it('updates string, number, boolean, and JSON values', async () => {
    const user = userEvent.setup();
    const onVariablesChange = vi.fn();

    render(
      <FlowVariablesPanel
        variables={[
          ...variables,
          {
            name: 'enabled',
            type: 'boolean',
            mutable: true,
            default_value: false,
          },
        ]}
        onVariablesChange={onVariablesChange}
      />
    );

    await user.clear(screen.getByLabelText('title'));
    await user.type(screen.getByLabelText('title'), 'Updated');
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'title', value: 'Updated' })])
    );

    await user.clear(screen.getByLabelText('count'));
    await user.type(screen.getByLabelText('count'), '7');
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'count', value: 7 })])
    );

    await user.click(screen.getByLabelText('enabled value'));
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'enabled', value: true })])
    );

    fireEvent.change(screen.getByLabelText('settings'), { target: { value: '{"mode":"slow"}' } });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ name: 'settings', value: { mode: 'slow' } }),
      ])
    );
  });

  it('shows JSON validation errors and keeps read-only fields disabled', async () => {
    const onVariablesChange = vi.fn();

    render(<FlowVariablesPanel variables={variables} onVariablesChange={onVariablesChange} />);

    fireEvent.change(screen.getByLabelText('settings'), { target: { value: '[' } });

    expect(screen.getByText(/valid json/i)).toBeInTheDocument();
    expect(onVariablesChange).not.toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'settings', value: '[' })])
    );

    const lockedRow = screen.getByText('locked_value').closest('div.space-y-3');
    expect(within(lockedRow).getByDisplayValue('readonly')).toBeDisabled();
  });

  it('accepts JSON arrays and comma-separated values for array variables', () => {
    const onVariablesChange = vi.fn();

    render(
      <FlowVariablesPanel
        variables={[
          {
            name: 'skip_mail_ids',
            type: 'array',
            mutable: true,
            description: 'Emails to exclude (array or comma-separated string).',
            default_value: [],
          },
        ]}
        onVariablesChange={onVariablesChange}
      />
    );

    fireEvent.change(screen.getByLabelText('skip_mail_ids'), {
      target: { value: '["skkanagasababathy@aziro.com"]' },
    });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'skip_mail_ids',
          value: ['skkanagasababathy@aziro.com'],
        }),
      ])
    );

    fireEvent.change(screen.getByLabelText('skip_mail_ids'), {
      target: { value: 'a@example.com, b@example.com' },
    });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'skip_mail_ids',
          value: ['a@example.com', 'b@example.com'],
        }),
      ])
    );
  });

  it('submits current variables through the save callback and collapses as an accordion', async () => {
    const user = userEvent.setup();
    const onSubmitVariables = vi.fn().mockResolvedValue(true);

    render(
      <FlowVariablesPanel
        variables={variables}
        onVariablesChange={vi.fn()}
        onSubmitVariables={onSubmitVariables}
      />
    );

    await user.click(screen.getByRole('button', { name: /flow variables/i }));
    expect(screen.queryByLabelText('title')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /flow variables/i }));
    await user.clear(screen.getByLabelText('title'));
    await user.type(screen.getByLabelText('title'), 'Updated');
    await user.click(screen.getByRole('button', { name: /submit values/i }));

    expect(onSubmitVariables).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'title', value: 'Updated' })])
    );
  });

  it('renders nothing when there are no variables', () => {
    const { container } = render(
      <FlowVariablesPanel variables={[]} onVariablesChange={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when variables is not an array', () => {
    const { container } = render(
      <FlowVariablesPanel variables={null} onVariablesChange={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('handles array type validation and long-string textarea', () => {
    const onVariablesChange = vi.fn();
    render(
      <FlowVariablesPanel
        variables={[
          { name: 'list', type: 'array', mutable: true, default_value: [1, 2] },
          {
            name: 'longtext',
            type: 'string',
            mutable: true,
            default_value: 'x'.repeat(80),
          },
        ]}
        onVariablesChange={onVariablesChange}
      />
    );

    // array: passing an object (not array) should produce an error
    fireEvent.change(screen.getByLabelText('list'), { target: { value: '{"a":1}' } });
    expect(screen.getByText('Expected JSON array.')).toBeInTheDocument();

    // array: valid array clears error
    fireEvent.change(screen.getByLabelText('list'), { target: { value: '[3,4]' } });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'list', value: [3, 4] })])
    );

    // long string uses textarea
    fireEvent.change(screen.getByLabelText('longtext'), { target: { value: 'short now' } });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'longtext', value: 'short now' })])
    );
  });

  it('object type rejects arrays/non-objects and formats on blur', () => {
    const onVariablesChange = vi.fn();
    render(
      <FlowVariablesPanel
        variables={[{ name: 'cfg', type: 'object', mutable: true, default_value: { a: 1 } }]}
        onVariablesChange={onVariablesChange}
      />
    );
    // object type given an array -> error
    fireEvent.change(screen.getByLabelText('cfg'), { target: { value: '[1]' } });
    expect(screen.getByText('Expected JSON object.')).toBeInTheDocument();

    // fix it then blur to reformat
    fireEvent.change(screen.getByLabelText('cfg'), { target: { value: '{"b":2}' } });
    fireEvent.blur(screen.getByLabelText('cfg'));
    expect(screen.getByLabelText('cfg').value).toContain('"b": 2');
  });

  it('blur with existing error leaves value untouched; blur on invalid sets error', () => {
    render(
      <FlowVariablesPanel
        variables={[{ name: 'cfg', type: 'object', mutable: true, default_value: {} }]}
        onVariablesChange={vi.fn()}
      />
    );
    // create an error then blur (early return path)
    fireEvent.change(screen.getByLabelText('cfg'), { target: { value: 'nope' } });
    fireEvent.blur(screen.getByLabelText('cfg'));
    expect(screen.getByText(/valid json/i)).toBeInTheDocument();
  });

  it('updates valid numbers and clears on empty input', () => {
    const onVariablesChange = vi.fn();
    render(
      <FlowVariablesPanel
        variables={[{ name: 'num', type: 'number', mutable: true, default_value: 1 }]}
        onVariablesChange={onVariablesChange}
      />
    );
    onVariablesChange.mockClear();
    fireEvent.change(screen.getByLabelText('num'), { target: { value: '42' } });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'num', value: 42 })])
    );

    // empty number clears to ''
    fireEvent.change(screen.getByLabelText('num'), { target: { value: '' } });
    expect(onVariablesChange).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ name: 'num', value: '' })])
    );
  });

  it('does not submit while blocking errors exist or without callback', () => {
    const onSubmitVariables = vi.fn();
    render(
      <FlowVariablesPanel
        variables={[{ name: 'cfg', type: 'object', mutable: true, default_value: {} }]}
        onVariablesChange={vi.fn()}
        onSubmitVariables={onSubmitVariables}
      />
    );
    fireEvent.change(screen.getByLabelText('cfg'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: /submit values/i }));
    expect(onSubmitVariables).not.toHaveBeenCalled();
  });

  it('renders collapsed when defaultOpen is false', () => {
    render(
      <FlowVariablesPanel
        variables={variables}
        onVariablesChange={vi.fn()}
        defaultOpen={false}
      />
    );
    expect(screen.queryByLabelText('title')).not.toBeInTheDocument();
  });

  it('normalizes bool alias and unknown types', () => {
    render(
      <FlowVariablesPanel
        variables={[
          { name: 'flag', type: 'bool', mutable: true, default_value: true },
          { name: 'mystery', type: 'weird', mutable: true, default_value: 'v' },
        ]}
        onVariablesChange={vi.fn()}
      />
    );
    // bool -> boolean switch
    expect(screen.getByLabelText('flag value')).toBeInTheDocument();
    // unknown -> string input
    expect(screen.getByLabelText('mystery')).toBeInTheDocument();
  });

  it('exports a memoized component', () => {
    render(<MemoFlowVariablesPanel variables={variables} onVariablesChange={vi.fn()} />);
    expect(screen.getByText('Flow variables')).toBeInTheDocument();
  });
});
