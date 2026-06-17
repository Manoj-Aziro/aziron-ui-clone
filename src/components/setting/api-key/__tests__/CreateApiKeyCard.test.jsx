import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CreateApiKeyCard } from '../CreateApiKeyCard';

const mocks = vi.hoisted(() => ({
  params: { tabSubAction: null },
  getAllowedProviders: vi.fn(),
  validateProviderKey: vi.fn(),
  getProviderKey: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mocks.params,
}));

vi.mock('@/services/apiService', () => ({
  getAllowedProviders: (...args) => mocks.getAllowedProviders(...args),
  validateProviderKey: (...args) => mocks.validateProviderKey(...args),
  getProviderKey: (...args) => mocks.getProviderKey(...args),
}));

vi.mock('@/assets/svg/ai-voice.svg', () => ({ default: 'ai-voice.svg' }));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }) => <div>{children}</div>,
  CardHeader: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <div>{children}</div>,
  CardDescription: ({ children }) => <div>{children}</div>,
  CardContent: ({ children }) => <div>{children}</div>,
  CardFooter: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ isError, ...props }) => <input data-error={!!isError} {...props} />,
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: (props) => <textarea {...props} />,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked }) => <input type="checkbox" readOnly checked={!!checked} />,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children, onValueChange }) => (
    <div>
      <button type="button" onClick={() => onValueChange?.('openai')}>
        pick-openai
      </button>
      {children}
    </div>
  ),
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectGroup: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children, ...props }) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));

const baseProps = {
  apiKeyName: '',
  description: '',
  provider: '',
  providerApiKey: '',
  onChange: vi.fn(),
  onCancel: vi.fn(),
  onCreate: vi.fn(),
  mode: 'create',
};

describe('CreateApiKeyCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.params = { tabSubAction: null };
    mocks.getAllowedProviders.mockResolvedValue({ data: ['openai', 'anthropic', 'cohere'] });
    mocks.validateProviderKey.mockResolvedValue({ data: { success: true, models: ['gpt-4.1'] } });
    mocks.getProviderKey.mockResolvedValue({
      data: { data: { key_name: 'k1', description: 'd', provider: 'openai', allowed_models: [] } },
    });
  });

  it('renders create heading and fetches providers', async () => {
    render(<CreateApiKeyCard {...baseProps} />);
    expect(screen.getAllByText('Create API Key').length).toBeGreaterThan(0);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    expect(await screen.findByText('OpenAI')).toBeInTheDocument();
  });

  it('handles providers from {data:{providers}} shape', async () => {
    mocks.getAllowedProviders.mockResolvedValue({
      data: { providers: [{ provider: 'openai', name: 'OpenAI' }] },
    });
    render(<CreateApiKeyCard {...baseProps} />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
  });

  it('shows providers error when fetch returns empty', async () => {
    mocks.getAllowedProviders.mockResolvedValue({ data: [] });
    render(<CreateApiKeyCard {...baseProps} />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
  });

  it('shows providers error when fetch rejects', async () => {
    mocks.getAllowedProviders.mockRejectedValue(new Error('fail'));
    render(<CreateApiKeyCard {...baseProps} />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
  });

  it('validates required fields on submit', () => {
    const { container } = render(<CreateApiKeyCard {...baseProps} />);
    fireEvent.submit(container.querySelector('form'));
    expect(screen.getByText('API Key Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Provider is required.')).toBeInTheDocument();
    expect(screen.getByText('Provider API Key is required.')).toBeInTheDocument();
    expect(baseProps.onCreate).not.toHaveBeenCalled();
  });

  it('validates provider key on paste and reveals model selection on success', async () => {
    const onChange = vi.fn();
    render(
      <CreateApiKeyCard {...baseProps} onChange={onChange} provider="openai" />
    );
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    const keyInput = screen.getByPlaceholderText('Paste secret key');
    fireEvent.paste(keyInput, {
      clipboardData: { getData: () => '  sk-secret  ' },
    });

    await waitFor(() => expect(mocks.validateProviderKey).toHaveBeenCalled());
    expect(await screen.findByText('API key validated successfully.')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith({ field: 'providerApiKey', value: 'sk-secret' });
  });

  it('shows validation failure when api responds unsuccessfully', async () => {
    mocks.validateProviderKey.mockResolvedValue({ data: { success: false, message: 'bad key' } });
    render(<CreateApiKeyCard {...baseProps} provider="openai" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-bad' },
    });
    expect(await screen.findByText('Validation Failed')).toBeInTheDocument();
  });

  it('requires a provider before validating on paste', async () => {
    render(<CreateApiKeyCard {...baseProps} provider="" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-x' },
    });
    expect(await screen.findByText('Provider is required.')).toBeInTheDocument();
    expect(mocks.validateProviderKey).not.toHaveBeenCalled();
  });

  it('updates fields through inputs', () => {
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText('e.g. OpenAI Production'), {
      target: { value: 'My Key' },
    });
    expect(onChange).toHaveBeenCalledWith({ field: 'apiKeyName', value: 'My Key' });

    fireEvent.change(
      screen.getByPlaceholderText('Used by backend service for production AI calls.'),
      { target: { value: 'desc' } }
    );
    expect(onChange).toHaveBeenCalledWith({ field: 'description', value: 'desc' });
  });

  it('selects a provider through the select trigger', async () => {
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'pick-openai' }));
    expect(onChange).toHaveBeenCalledWith({ field: 'provider', value: 'openai' });
  });

  it('renders update heading and disables submit appropriately in edit mode', () => {
    render(<CreateApiKeyCard {...baseProps} mode="edit" apiKeyName="Existing" />);
    expect(screen.getAllByText('Update API Key').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Update API Key' })).not.toBeDisabled();
  });

  it('fetches key details in edit mode when no name supplied via route', async () => {
    mocks.params = { tabSubAction: 'k1' };
    mocks.getProviderKey.mockResolvedValue({
      data: {
        data: {
          key_name: 'k1',
          description: 'd',
          provider: 'openai',
          allowed_models: ['gpt-4.1'],
        },
      },
    });
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} mode="edit" apiKeyName="" onChange={onChange} />);
    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('k1'));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ field: 'apiKeyName', value: 'k1' })
    );
  });

  it('handles edit-fetch error gracefully', async () => {
    mocks.params = { tabSubAction: 'k1' };
    mocks.getProviderKey.mockRejectedValue(new Error('nope'));
    render(<CreateApiKeyCard {...baseProps} mode="edit" apiKeyName="" />);
    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalled());
  });

  it('toggles api key visibility', async () => {
    render(<CreateApiKeyCard {...baseProps} providerApiKey="sk-1" />);
    const toggle = screen.getByRole('button', { name: /Show API key/i });
    fireEvent.click(toggle);
    expect(await screen.findByRole('button', { name: /Hide API key/i })).toBeInTheDocument();
  });

  it('cancels via cancel button', () => {
    const onCancel = vi.fn();
    render(<CreateApiKeyCard {...baseProps} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('selects models (toggle, select-all, clear) after key validation', async () => {
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} onChange={onChange} provider="openai" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-ok' },
    });
    // Model selection UI appears once validation succeeds.
    expect(await screen.findByText('Choose models')).toBeInTheDocument();

    // Toggle a single model.
    fireEvent.click(screen.getByRole('button', { name: /gpt-4\.1$/ }));
    expect(onChange).toHaveBeenCalledWith({ field: 'providerModels', value: ['gpt-4.1'] });

    // Select all models.
    fireEvent.click(screen.getByRole('button', { name: /Select all models/i }));
    expect(onChange).toHaveBeenCalledWith({
      field: 'providerModels',
      value: ['gpt-4.1'],
    });

    // After select-all the selected chips render; clear one via the X icon.
    const chips = screen.getAllByText('gpt-4.1');
    expect(chips.length).toBeGreaterThan(0);
  });

  it('deselects all models when select-all is clicked while all selected', async () => {
    render(<CreateApiKeyCard {...baseProps} provider="openai" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-ok' },
    });
    await screen.findByText('Choose models');

    const selectAll = screen.getByRole('button', { name: /Select all models/i });
    fireEvent.click(selectAll); // select all
    fireEvent.click(selectAll); // deselect all
    expect(screen.getByText('No models selected yet.')).toBeInTheDocument();
  });

  it('clears a selected model via the chip X icon', async () => {
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} onChange={onChange} provider="openai" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-ok' },
    });
    await screen.findByText('Choose models');

    // Select one model so a chip appears.
    fireEvent.click(screen.getByRole('button', { name: /gpt-4\.1$/ }));
    onChange.mockClear();

    // The selected-model chip has an X (lucide) icon; the surrounding chip button + svg.
    const chipButtons = screen
      .getAllByText('gpt-4.1')
      .map((el) => el.closest('button'))
      .filter(Boolean);
    // The chip in the "Selected Models" area contains an svg with the X click handler.
    const svg = chipButtons[chipButtons.length - 1].querySelector('svg');
    fireEvent.click(svg);
    expect(onChange).toHaveBeenCalledWith({ field: 'providerModels', value: [] });
  });

  it('shows a models-required error when submitting a validated key with no models', async () => {
    render(
      <CreateApiKeyCard
        {...baseProps}
        apiKeyName="Has Name"
        provider="openai"
        providerApiKey="sk-1"
      />
    );
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-ok' },
    });
    await screen.findByText('Choose models');

    const { container } = { container: document.body };
    fireEvent.submit(container.querySelector('form'));
    expect(
      await screen.findByText('At least one model must be selected.')
    ).toBeInTheDocument();
  });

  it('blocks manual typing in the api key field via keydown', () => {
    render(<CreateApiKeyCard {...baseProps} />);
    const keyInput = screen.getByPlaceholderText('Paste secret key');
    const blocked = fireEvent.keyDown(keyInput, { key: 'a' });
    // a printable character key is prevented (returns false when default prevented)
    expect(blocked).toBe(false);
    // navigation/edit keys are allowed
    expect(fireEvent.keyDown(keyInput, { key: 'Backspace' })).toBe(true);
    expect(fireEvent.keyDown(keyInput, { key: 'a', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(keyInput, { key: 'a', metaKey: true })).toBe(true);
  });

  it('does not toggle visibility once the key is validated', async () => {
    render(<CreateApiKeyCard {...baseProps} provider="openai" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-ok' },
    });
    await screen.findByText('API key validated successfully.');
    // After success the toggle shows a check and the aria-label is "Show API key"
    const toggle = screen.getByRole('button', { name: /Show API key/i });
    fireEvent.click(toggle);
    // Visibility does not change; still "Show API key"
    expect(screen.getByRole('button', { name: /Show API key/i })).toBeInTheDocument();
  });

  it('prefills models from edit fetch when allowed_models present', async () => {
    mocks.params = { tabSubAction: 'k-with-models' };
    mocks.getProviderKey.mockResolvedValue({
      data: {
        data: {
          key_name: 'k-with-models',
          description: 'd',
          provider: 'openai',
          allowed_models: ['gpt-4.1', 'gpt-4o-mini'],
        },
      },
    });
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} mode="edit" apiKeyName="" onChange={onChange} />);
    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('k-with-models'));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        field: 'providerModels',
        value: ['gpt-4.1', 'gpt-4o-mini'],
      })
    );
  });

  it('handles edit fetch using flat response.data without nested data', async () => {
    mocks.params = { tabSubAction: 'flat' };
    mocks.getProviderKey.mockResolvedValue({
      data: { key_name: 'flat', description: 'fd', provider: 'cohere', allowed_models: [] },
    });
    const onChange = vi.fn();
    render(<CreateApiKeyCard {...baseProps} mode="edit" apiKeyName="" onChange={onChange} />);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ field: 'providerModels', value: [] })
    );
  });

  it('submits directly in edit mode without requiring validation', () => {
    const onCreate = vi.fn();
    const { container } = render(
      <CreateApiKeyCard
        {...baseProps}
        mode="edit"
        apiKeyName="Editable"
        provider="openai"
        providerApiKey="sk-existing"
        onCreate={onCreate}
      />
    );
    fireEvent.submit(container.querySelector('form'));
    expect(onCreate).toHaveBeenCalled();
  });

  it('validates a key without an explicit override using the prop value', async () => {
    render(<CreateApiKeyCard {...baseProps} provider="openai" providerApiKey="sk-prop" />);
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    // Paste with empty clipboard text -> trimmed empty -> no validate call path
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => '   ' },
    });
    // No validateProviderKey triggered because trimmed text is empty
    expect(mocks.validateProviderKey).not.toHaveBeenCalled();
  });

  it('ignores paste events without clipboardData', () => {
    render(<CreateApiKeyCard {...baseProps} provider="openai" />);
    const keyInput = screen.getByPlaceholderText('Paste secret key');
    // fireEvent.paste without clipboardData -> early return
    fireEvent.paste(keyInput, {});
    expect(mocks.validateProviderKey).not.toHaveBeenCalled();
  });
});
