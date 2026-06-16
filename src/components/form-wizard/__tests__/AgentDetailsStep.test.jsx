import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import apiClient from '@/lib/apiClient';
import { AgentDetailsStep } from '../AgentDetailsStep';

vi.mock('@/lib/apiClient', () => ({
  default: { get: vi.fn() },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

// useSidebar – default desktop; one test overrides to mobile.
const mockUseSidebar = vi.fn(() => ({ isMobile: false }));
vi.mock('@/components/ui/sidebar', () => ({
  useSidebar: () => mockUseSidebar(),
}));

// Simplify Radix-based Select to native controls so handlers fire reliably.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children, disabled }) => (
    <select
      data-testid="mock-select"
      disabled={disabled}
      value={value || ''}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      <option value="">--</option>
      {children}
    </select>
  ),
  SelectContent: ({ children }) => <>{children}</>,
  SelectGroup: ({ children }) => <>{children}</>,
  SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
  SelectLabel: ({ children }) => <optgroup label={children} />,
  SelectTrigger: ({ children }) => <>{children}</>,
  SelectValue: () => null,
}));

// Slider that exposes buttons to trigger onValueChange with valid/invalid values.
vi.mock('@/components/ui/slider', () => ({
  Slider: ({ onValueChange, 'aria-label': ariaLabel }) => (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        data-testid="mock-slider"
        onClick={() => onValueChange?.([0.42])}
      >
        slider
      </button>
      <button
        type="button"
        data-testid="mock-slider-invalid"
        onClick={() => onValueChange?.([5])}
      >
        slider-invalid
      </button>
    </>
  ),
}));

const MODELS_RESPONSE = {
  data: {
    data: {
      openai: [{ models: ['gpt-4', 'gpt-3.5'] }],
      anthropic: [{ models: ['claude-3'] }],
    },
  },
};

describe('AgentDetailsStep', () => {
  const onFieldChange = vi.fn();
  const baseValues = {
    name: '',
    description: '',
    systemPrompt: '',
    llmProvider: '',
    llmModel: '',
    temperature: 0.7,
    isRag: false,
    quickPrompts: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSidebar.mockReturnValue({ isMobile: false });
    apiClient.get.mockResolvedValue(MODELS_RESPONSE);
  });

  it('loads providers and updates text fields', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/search/discovery/models');
    });

    fireEvent.change(screen.getByLabelText('nameLabel'), { target: { value: 'Agent X' } });
    expect(onFieldChange).toHaveBeenCalledWith('name', 'Agent X');

    fireEvent.change(screen.getByLabelText('descriptionLabel'), {
      target: { value: 'Does things' },
    });
    expect(onFieldChange).toHaveBeenCalledWith('description', 'Does things');

    fireEvent.change(screen.getByLabelText('systemPromptLabel'), {
      target: { value: 'You are helpful' },
    });
    expect(onFieldChange).toHaveBeenCalledWith('systemPrompt', 'You are helpful');
  });

  it('handles provider change which resets the model', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const selects = screen.getAllByTestId('mock-select');
    // First select is the provider.
    fireEvent.change(selects[0], { target: { value: 'openai' } });

    expect(onFieldChange).toHaveBeenCalledWith('llmProvider', 'openai');
    expect(onFieldChange).toHaveBeenCalledWith('llmModel', '');
  });

  it('updates the model after a provider has been selected', async () => {
    render(
      <AgentDetailsStep
        values={{ ...baseValues, llmProvider: 'openai' }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const selects = screen.getAllByTestId('mock-select');
    // Second select is the model; it should be enabled now.
    fireEvent.change(selects[1], { target: { value: 'gpt-4' } });

    expect(onFieldChange).toHaveBeenCalledWith('llmModel', 'gpt-4');
  });

  it('updates temperature via the slider', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('mock-slider'));
    expect(onFieldChange).toHaveBeenCalledWith('temperature', 0.42);
  });

  it('shows a temperature range error for an out-of-range value', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('mock-slider-invalid'));
    expect(onFieldChange).toHaveBeenCalledWith('temperature', 5);

    // Validation (mode: onChange) flags the out-of-range value.
    expect(await screen.findByText('temperatureRangeHint')).toBeInTheDocument();
  });

  it('renders the RAG switch from incoming values and syncs toggles to wizard state', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/search/discovery/models');
    });

    const ragSwitch = screen.getByRole('switch', { name: 'ragModeLabel' });
    expect(ragSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(ragSwitch);

    expect(onFieldChange).toHaveBeenCalledWith('isRag', true);
  });

  it('keeps the RAG switch checked when editing an agent that already has RAG enabled', async () => {
    render(
      <AgentDetailsStep
        values={{
          ...baseValues,
          isRag: true,
        }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith('/api/v1/search/discovery/models');
    });

    expect(screen.getByRole('switch', { name: 'ragModeLabel' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('adds, edits, blurs and deletes quick prompts', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    // Add a quick prompt.
    fireEvent.click(screen.getByTestId('add-quick-prompt-button'));
    expect(onFieldChange).toHaveBeenCalledWith('quickPrompts', [{ label: '', prompt: '' }]);

    // Edit the label.
    const labelInput = await screen.findByTestId('quick-prompt-label-0');
    fireEvent.change(labelInput, { target: { value: 'Greeting' } });
    fireEvent.blur(labelInput);

    // Edit the prompt.
    const promptInput = screen.getByTestId('quick-prompt-prompt-0');
    fireEvent.change(promptInput, { target: { value: 'Say hi' } });
    fireEvent.blur(promptInput);

    // Delete the row.
    fireEvent.click(screen.getByTestId('quick-prompt-delete-0'));

    // Last quickPrompts update should be an empty array after delete.
    const quickPromptCalls = onFieldChange.mock.calls.filter((c) => c[0] === 'quickPrompts');
    expect(quickPromptCalls[quickPromptCalls.length - 1][1]).toEqual([]);
  });

  it('shows validation errors on empty quick prompt fields after blur', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('add-quick-prompt-button'));

    const labelInput = await screen.findByTestId('quick-prompt-label-0');
    fireEvent.blur(labelInput);
    expect(await screen.findByText('quickPromptsLabelRequired')).toBeInTheDocument();

    const promptInput = screen.getByTestId('quick-prompt-prompt-0');
    fireEvent.blur(promptInput);
    expect(await screen.findByText('quickPromptsPromptRequired')).toBeInTheDocument();
  });

  it('renders existing quick prompts from values', async () => {
    render(
      <AgentDetailsStep
        values={{
          ...baseValues,
          quickPrompts: [
            { label: 'A', prompt: 'Prompt A' },
            { label: 'B', prompt: 'Prompt B' },
          ],
        }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    expect(screen.getByTestId('quick-prompt-row-0')).toBeInTheDocument();
    expect(screen.getByTestId('quick-prompt-row-1')).toBeInTheDocument();
  });

  it('renders the mobile add-prompt label when on mobile', async () => {
    mockUseSidebar.mockReturnValue({ isMobile: true });

    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    expect(screen.getByText('quickPromptsAddMobileButton')).toBeInTheDocument();
  });

  it('handles a model-loading API failure without crashing', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    apiClient.get.mockRejectedValueOnce(new Error('network'));

    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Failed to load LLM providers/models',
        expect.any(Error)
      );
    });

    // Provider select still renders.
    expect(screen.getAllByTestId('mock-select').length).toBeGreaterThan(0);
    consoleErrorSpy.mockRestore();
  });

  it('syncs the form when incoming values change', async () => {
    const { rerender } = render(
      <AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    await act(async () => {
      rerender(
        <AgentDetailsStep
          values={{ ...baseValues, name: 'Synced Name' }}
          onFieldChange={onFieldChange}
        />
      );
    });

    expect(screen.getByLabelText('nameLabel')).toHaveValue('Synced Name');
  });

  it('normalizes missing/empty values to defaults', async () => {
    // Pass an object missing several keys and with an empty-string temperature to
    // exercise the normalizeValues fallback branches.
    render(
      <AgentDetailsStep
        values={{ name: undefined, temperature: '', quickPrompts: undefined }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    // Empty temperature normalizes to 0.7 -> slider value label "0.70".
    expect(screen.getByText('0.70')).toBeInTheDocument();
    // name fallback is empty string.
    expect(screen.getByLabelText('nameLabel')).toHaveValue('');
  });

  it('shows an empty model list for a provider that has no models mapping', async () => {
    // Provider "anthropic" maps to ['claude-3']; pick one with empty models.
    apiClient.get.mockResolvedValue({
      data: { data: { emptyprovider: [{ models: [] }] } },
    });

    render(
      <AgentDetailsStep
        values={{ ...baseValues, llmProvider: 'emptyprovider' }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const selects = screen.getAllByTestId('mock-select');
    // Model select enabled (provider set) but has only the placeholder option.
    expect(selects[1]).not.toBeDisabled();
  });

  it('handles a provider whose discovery entry has no models array', async () => {
    apiClient.get.mockResolvedValue({
      data: { data: { weird: [{}] } },
    });

    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const selects = screen.getAllByTestId('mock-select');
    fireEvent.change(selects[0], { target: { value: 'weird' } });
    expect(onFieldChange).toHaveBeenCalledWith('llmProvider', 'weird');
  });

  it('marks quick prompt fields touched when typed with non-empty values', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('add-quick-prompt-button'));

    const promptInput = await screen.findByTestId('quick-prompt-prompt-0');
    // Typing a non-empty prompt marks both label and prompt touched (trim branch).
    fireEvent.change(promptInput, { target: { value: 'hello' } });

    const quickPromptCalls = onFieldChange.mock.calls.filter((c) => c[0] === 'quickPrompts');
    expect(quickPromptCalls[quickPromptCalls.length - 1][1]).toEqual([
      { label: '', prompt: 'hello' },
    ]);
  });

  it('marks the prompt touched when typing a non-empty label', async () => {
    render(<AgentDetailsStep values={baseValues} onFieldChange={onFieldChange} />);

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('add-quick-prompt-button'));

    const labelInput = await screen.findByTestId('quick-prompt-label-0');
    // Non-empty label change marks both label & prompt touched (the trim branch).
    fireEvent.change(labelInput, { target: { value: 'Greeting' } });

    const quickPromptCalls = onFieldChange.mock.calls.filter((c) => c[0] === 'quickPrompts');
    expect(quickPromptCalls[quickPromptCalls.length - 1][1]).toEqual([
      { label: 'Greeting', prompt: '' },
    ]);
  });

  it('blurs the prompt field with a non-empty value to mark label touched', async () => {
    render(
      <AgentDetailsStep
        values={{ ...baseValues, quickPrompts: [{ label: '', prompt: 'has value' }] }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const promptInput = await screen.findByTestId('quick-prompt-prompt-0');
    // Blur with a non-empty prompt marks the label touched too (the trim branch in onBlur).
    fireEvent.blur(promptInput);

    // Label input blur with non-empty value marks prompt touched.
    const labelInput = screen.getByTestId('quick-prompt-label-0');
    fireEvent.change(labelInput, { target: { value: 'Now set' } });
    fireEvent.blur(labelInput);

    expect(screen.getByTestId('quick-prompt-row-0')).toBeInTheDocument();
  });

  it('does not exceed five quick prompts', async () => {
    const fivePrompts = Array.from({ length: 5 }, (_, i) => ({
      label: `L${i}`,
      prompt: `P${i}`,
    }));

    render(
      <AgentDetailsStep
        values={{ ...baseValues, quickPrompts: fivePrompts }}
        onFieldChange={onFieldChange}
      />
    );

    await waitFor(() => expect(apiClient.get).toHaveBeenCalled());

    const addBtn = screen.getByTestId('add-quick-prompt-button');
    expect(addBtn).toBeDisabled();
  });
});
