import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import apiClient from '@/lib/apiClient';
import { AgentDetailsStep } from '../AgentDetailsStep';

// --- Mocks -----------------------------------------------------------------

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => opts?.defaultValue || key,
  }),
}));

vi.mock('lucide-react', () => ({
  Plus: () => <svg data-testid="icon-plus" />,
  Trash2: () => <svg data-testid="icon-trash" />,
}));

// Simple deterministic Select stub. Renders SelectItem children as <option> so
// that we can change the value via a native <select> element, and forwards the
// disabled flag so the disabled branch is exercised.
vi.mock('@/components/ui/select', () => {
  const React = require('react');
  const SelectItem = ({ value, children }) => (
    <div data-select-item-value={value}>{children}</div>
  );
  return {
    Select: ({ value, onValueChange, children, disabled }) => {
      // Collect <SelectItem> values from the (possibly deeply nested) children
      // by detecting React elements whose type is our mocked SelectItem.
      const items = [];
      const walk = (nodes) => {
        React.Children.forEach(nodes, (child) => {
          if (!child || typeof child !== 'object') return;
          if (child.type === SelectItem) {
            items.push(child.props.value);
          }
          if (child.props?.children) walk(child.props.children);
        });
      };
      walk(children);
      return (
        <div data-testid="select-wrap">
          <select
            data-testid="select-native"
            disabled={disabled}
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
          >
            <option value="" />
            {items.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          {children}
        </div>
      );
    },
    SelectContent: ({ children }) => <div>{children}</div>,
    SelectGroup: ({ children }) => <div>{children}</div>,
    SelectLabel: ({ children }) => <div>{children}</div>,
    SelectItem,
    SelectTrigger: ({ children, isError }) => (
      <div data-testid="select-trigger" data-error={Boolean(isError)}>
        {children}
      </div>
    ),
    SelectValue: ({ placeholder }) => <span>{placeholder}</span>,
  };
});

// Slider stub exposing onValueChange via a button + number input.
vi.mock('@/components/ui/slider', () => ({
  Slider: ({ value, onValueChange, 'aria-label': ariaLabel }) => (
    <input
      data-testid="slider"
      aria-label={ariaLabel}
      type="range"
      value={value?.[0] ?? 0}
      onChange={(e) => onValueChange([parseFloat(e.target.value)])}
    />
  ),
}));

// useSidebar -> controllable mobile flag.
let mockSidebar = { isMobile: false };
vi.mock('@/components/ui/sidebar', () => ({
  useSidebar: () => mockSidebar,
}));

// --- Helpers ---------------------------------------------------------------

const DISCOVERY_RESPONSE = {
  data: {
    data: {
      openai: [{ models: ['gpt-4o', 'gpt-4o-mini'] }],
      anthropic: [{ models: ['claude-3-opus'] }],
      // provider whose first entry has no models array -> falls back to []
      broken: [{ notModels: true }],
    },
  },
};

function makeProps(overrides = {}) {
  return {
    values: {
      name: '',
      description: '',
      systemPrompt: '',
      llmProvider: '',
      llmModel: '',
      temperature: 0.7,
      quickPrompts: [],
      ...overrides,
    },
    onFieldChange: vi.fn(),
  };
}

beforeEach(() => {
  mockSidebar = { isMobile: false };
  apiClient.get.mockReset();
  apiClient.get.mockResolvedValue(DISCOVERY_RESPONSE);
});

// --- Tests -----------------------------------------------------------------

describe('AgentDetailsStep', () => {
  it('renders the core fields and loads providers from the discovery API', async () => {
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);

    expect(screen.getByLabelText('nameLabel')).toBeInTheDocument();
    expect(screen.getByLabelText('descriptionLabel')).toBeInTheDocument();
    expect(screen.getByLabelText('systemPromptLabel')).toBeInTheDocument();
    expect(screen.getByTestId('advanced-config-section')).toBeInTheDocument();

    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/search/discovery/models')
    );

    // provider options become available
    const providerSelect = screen.getAllByTestId('select-native')[0];
    await waitFor(() =>
      expect(within(providerSelect).getByRole('option', { name: 'openai' })).toBeInTheDocument()
    );
  });

  it('updates name, description and systemPrompt via onFieldChange', () => {
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);

    fireEvent.change(screen.getByLabelText('nameLabel'), {
      target: { value: 'My Agent' },
    });
    fireEvent.change(screen.getByLabelText('descriptionLabel'), {
      target: { value: 'Does things' },
    });
    fireEvent.change(screen.getByLabelText('systemPromptLabel'), {
      target: { value: 'You are helpful' },
    });

    expect(props.onFieldChange).toHaveBeenCalledWith('name', 'My Agent');
    expect(props.onFieldChange).toHaveBeenCalledWith('description', 'Does things');
    expect(props.onFieldChange).toHaveBeenCalledWith('systemPrompt', 'You are helpful');
  });

  it('selecting a provider resets the model and enables the model select', async () => {
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const selects = screen.getAllByTestId('select-native');
    const providerSelect = selects[0];
    const modelSelect = selects[1];

    // model select is disabled until a provider is picked
    expect(modelSelect).toBeDisabled();

    await waitFor(() =>
      expect(within(providerSelect).getByRole('option', { name: 'openai' })).toBeInTheDocument()
    );
    fireEvent.change(providerSelect, { target: { value: 'openai' } });

    expect(props.onFieldChange).toHaveBeenCalledWith('llmProvider', 'openai');
    // handleProviderChange clears model
    expect(props.onFieldChange).toHaveBeenCalledWith('llmModel', '');

    // now model select is enabled and shows the provider's models
    await waitFor(() => {
      const m = screen.getAllByTestId('select-native')[1];
      expect(m).not.toBeDisabled();
      expect(within(m).getByRole('option', { name: 'gpt-4o' })).toBeInTheDocument();
    });
  });

  it('selecting a model calls onFieldChange with the chosen model', async () => {
    const props = makeProps({ llmProvider: 'openai' });
    render(<AgentDetailsStep {...props} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    await waitFor(() => {
      const m = screen.getAllByTestId('select-native')[1];
      expect(within(m).getByRole('option', { name: 'gpt-4o-mini' })).toBeInTheDocument();
    });

    const modelSelect = screen.getAllByTestId('select-native')[1];
    fireEvent.change(modelSelect, { target: { value: 'gpt-4o-mini' } });

    expect(props.onFieldChange).toHaveBeenCalledWith('llmModel', 'gpt-4o-mini');
  });

  it('falls back to an empty model list for providers without a models array', async () => {
    const props = makeProps({ llmProvider: 'broken' });
    render(<AgentDetailsStep {...props} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    await waitFor(() => {
      const m = screen.getAllByTestId('select-native')[1];
      expect(m).not.toBeDisabled();
      // only the empty placeholder option exists, no model options
      expect(within(m).queryByRole('option', { name: /gpt/ })).not.toBeInTheDocument();
    });
  });

  it('handles a failed discovery API call gracefully', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    apiClient.get.mockRejectedValueOnce(new Error('boom'));

    const props = makeProps();
    render(<AgentDetailsStep {...props} />);

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        'Failed to load LLM providers/models',
        expect.any(Error)
      )
    );

    // no provider options rendered
    const providerSelect = screen.getAllByTestId('select-native')[0];
    expect(within(providerSelect).queryByRole('option', { name: 'openai' })).not.toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it('handles an empty/undefined discovery response shape', async () => {
    apiClient.get.mockResolvedValueOnce({});
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());
    const providerSelect = screen.getAllByTestId('select-native')[0];
    expect(within(providerSelect).queryByRole('option', { name: 'openai' })).not.toBeInTheDocument();
  });

  it('renders the temperature value and updates it through the slider', () => {
    const props = makeProps({ temperature: 0.3 });
    render(<AgentDetailsStep {...props} />);

    expect(screen.getByText('0.30')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('slider'), { target: { value: '0.9' } });
    expect(props.onFieldChange).toHaveBeenCalledWith('temperature', 0.9);
    expect(screen.getByText('0.90')).toBeInTheDocument();
  });

  it('adds a quick prompt row and respects the 5-row maximum', () => {
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);

    const addBtn = screen.getByTestId('add-quick-prompt-button');

    // add up to 5
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(addBtn);
    }
    expect(screen.getByTestId('quick-prompts-list')).toBeInTheDocument();
    expect(screen.getAllByTestId(/quick-prompt-row-/)).toHaveLength(5);
    expect(addBtn).toBeDisabled();

    // a 6th click is a no-op (button disabled, branch length < 5 false)
    fireEvent.click(addBtn);
    expect(screen.getAllByTestId(/quick-prompt-row-/)).toHaveLength(5);

    const lastCall = props.onFieldChange.mock.calls
      .filter(([f]) => f === 'quickPrompts')
      .pop();
    expect(lastCall[1]).toHaveLength(5);
  });

  it('shows the mobile add-button label when sidebar is mobile', () => {
    mockSidebar = { isMobile: true };
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);
    expect(screen.getByText('quickPromptsAddMobileButton')).toBeInTheDocument();
  });

  it('uses isMobile=false fallback when sidebar context is null', () => {
    mockSidebar = null;
    const props = makeProps();
    render(<AgentDetailsStep {...props} />);
    expect(screen.getByText('quickPromptsAddButton')).toBeInTheDocument();
  });

  it('edits quick prompt label and prompt, updating onFieldChange', () => {
    const props = makeProps({
      quickPrompts: [{ label: '', prompt: '' }],
    });
    render(<AgentDetailsStep {...props} />);

    const labelInput = screen.getByTestId('quick-prompt-label-0');
    const promptInput = screen.getByTestId('quick-prompt-prompt-0');

    fireEvent.change(labelInput, { target: { value: 'Greeting' } });
    fireEvent.change(promptInput, { target: { value: 'Say hi' } });

    const promptCalls = props.onFieldChange.mock.calls.filter(([f]) => f === 'quickPrompts');
    const last = promptCalls.pop();
    expect(last[1]).toEqual([{ label: 'Greeting', prompt: 'Say hi' }]);
  });

  it('shows validation messages after blurring empty quick prompt fields', async () => {
    const props = makeProps({
      quickPrompts: [{ label: '', prompt: '' }],
    });
    render(<AgentDetailsStep {...props} />);

    fireEvent.blur(screen.getByTestId('quick-prompt-label-0'), {
      target: { value: '' },
    });
    fireEvent.blur(screen.getByTestId('quick-prompt-prompt-0'), {
      target: { value: '' },
    });

    await waitFor(() => {
      expect(screen.getByText('quickPromptsLabelRequired')).toBeInTheDocument();
      expect(screen.getByText('quickPromptsPromptRequired')).toBeInTheDocument();
    });
  });

  it('marks both fields touched when blurring with a non-empty value', async () => {
    const props = makeProps({
      quickPrompts: [{ label: '', prompt: '' }],
    });
    render(<AgentDetailsStep {...props} />);

    // blur label with text -> sets label & prompt touched
    fireEvent.blur(screen.getByTestId('quick-prompt-label-0'), {
      target: { value: 'has text' },
    });
    // blur prompt with text -> sets prompt & label touched
    fireEvent.blur(screen.getByTestId('quick-prompt-prompt-0'), {
      target: { value: 'also text' },
    });

    // No required error shown because the blurred values had text;
    // the still-empty stored fields surface as required after trigger.
    await waitFor(() => {
      // label field is empty in stored state -> required message appears
      expect(screen.getByText('quickPromptsLabelRequired')).toBeInTheDocument();
    });
  });

  it('deletes a quick prompt row and clears the list when last is removed', () => {
    const props = makeProps({
      quickPrompts: [
        { label: 'a', prompt: 'pa' },
        { label: 'b', prompt: 'pb' },
      ],
    });
    render(<AgentDetailsStep {...props} />);

    expect(screen.getAllByTestId(/quick-prompt-row-/)).toHaveLength(2);

    fireEvent.click(screen.getByTestId('quick-prompt-delete-0'));
    expect(screen.getAllByTestId(/quick-prompt-row-/)).toHaveLength(1);

    fireEvent.click(screen.getByTestId('quick-prompt-delete-0'));
    expect(screen.queryByTestId('quick-prompts-list')).not.toBeInTheDocument();

    const promptCalls = props.onFieldChange.mock.calls.filter(([f]) => f === 'quickPrompts');
    expect(promptCalls.pop()[1]).toEqual([]);
  });

  it('re-syncs the form when incoming values prop changes', () => {
    const props = makeProps({ name: 'Original' });
    const { rerender } = render(<AgentDetailsStep {...props} />);

    expect(screen.getByLabelText('nameLabel')).toHaveValue('Original');

    rerender(
      <AgentDetailsStep
        {...props}
        values={{ ...props.values, name: 'Updated' }}
      />
    );

    expect(screen.getByLabelText('nameLabel')).toHaveValue('Updated');
  });

  it('normalizes missing/blank values via the default props path', () => {
    // temperature provided as '' should normalize to 0.7
    const props = makeProps({ temperature: '' });
    render(<AgentDetailsStep {...props} />);
    expect(screen.getByText('0.70')).toBeInTheDocument();
  });

  it('handles undefined values object using normalize defaults', () => {
    const onFieldChange = vi.fn();
    render(<AgentDetailsStep values={{}} onFieldChange={onFieldChange} />);
    expect(screen.getByText('0.70')).toBeInTheDocument();
    expect(screen.getByLabelText('nameLabel')).toHaveValue('');
  });
});
