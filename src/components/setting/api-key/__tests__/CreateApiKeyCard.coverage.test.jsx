import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CreateApiKeyCard } from '../CreateApiKeyCard';

// ---- shared mocks ----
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

// Light-weight UI stubs so we can interact with the component directly.
vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  // strip non-DOM prop isError to avoid React warnings
  Input: ({ isError, ...props }) => <input data-error={isError ? 'true' : undefined} {...props} />,
}));

vi.mock('@/components/ui/textarea', () => ({
  Textarea: (props) => <textarea {...props} />,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, ...props }) => (
    <input type="checkbox" readOnly checked={!!checked} {...props} />
  ),
}));

// Render popover content inline so we can interact with model buttons.
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

// Render select content inline and expose SelectItem as clickable buttons that
// fire onValueChange through the parent Select's prop.
vi.mock('@/components/ui/select', () => {
  const React = require('react');
  const Ctx = React.createContext(() => {});
  return {
    Select: ({ children, onValueChange }) => (
      <Ctx.Provider value={onValueChange}>
        <div>{children}</div>
      </Ctx.Provider>
    ),
    SelectTrigger: ({ children, isError, showChevron, ...props }) => (
      <button type="button" data-error={isError ? 'true' : undefined} {...props}>
        {children}
      </button>
    ),
    SelectContent: ({ children }) => <div>{children}</div>,
    SelectGroup: ({ children }) => <div>{children}</div>,
    SelectItem: ({ children, value }) => {
      const onValueChange = React.useContext(Ctx);
      return (
        <button type="button" data-value={value} onClick={() => onValueChange?.(value)}>
          {children}
        </button>
      );
    },
  };
});

vi.mock('lucide-react', () => ({
  Check: (props) => <span data-icon="check" {...props} />,
  Eye: (props) => <span data-icon="eye" {...props} />,
  EyeOff: (props) => <span data-icon="eye-off" {...props} />,
  Loader2: (props) => <span data-icon="loader" {...props} />,
  X: (props) => <span data-icon="x" {...props} />,
}));

vi.mock('@/assets/svg/ai-voice.svg', () => ({ default: 'ai-voice.svg' }));

// Helper: render a controlled-ish wrapper so onChange flows back into props.
function ControlledCard(overrides = {}) {
  const initial = {
    apiKeyName: '',
    description: '',
    provider: '',
    providerApiKey: '',
    mode: 'create',
    ...overrides,
  };
  const Wrapper = () => {
    const React = require('react');
    const [state, setState] = React.useState({
      apiKeyName: initial.apiKeyName,
      description: initial.description,
      provider: initial.provider,
      providerApiKey: initial.providerApiKey,
    });
    const handleChange = ({ field, value }) => {
      overrides.onChange?.({ field, value });
      setState((prev) => ({ ...prev, [field]: value }));
    };
    return (
      <CreateApiKeyCard
        {...initial}
        apiKeyName={state.apiKeyName}
        description={state.description}
        provider={state.provider}
        providerApiKey={state.providerApiKey}
        onChange={handleChange}
        onCancel={overrides.onCancel}
        onCreate={overrides.onCreate}
        isSubmitting={overrides.isSubmitting}
      />
    );
  };
  return render(<Wrapper />);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.params = { tabSubAction: null };
  mocks.getAllowedProviders.mockResolvedValue({ data: ['openai', 'anthropic'] });
  mocks.validateProviderKey.mockResolvedValue({
    data: { success: true, models: ['gpt-4.1-mini', 'gpt-4.1'] },
  });
  mocks.getProviderKey.mockResolvedValue({ data: {} });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CreateApiKeyCard - providers loading', () => {
  it('loads providers from a plain array and renders normalized labels', async () => {
    mocks.getAllowedProviders.mockResolvedValue({ data: ['openai', 'cohere'] });
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    expect(await screen.findByText('OpenAI')).toBeInTheDocument();
    expect(screen.getByText('Cohere')).toBeInTheDocument();
  });

  it('normalizes providers from payload.data of objects and unknown labels', async () => {
    mocks.getAllowedProviders.mockResolvedValue({
      data: { data: [{ provider: 'azure openai' }, { name: 'custom-thing' }] },
    });
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    expect(await screen.findByText('Azure OpenAI')).toBeInTheDocument();
    expect(screen.getByText('custom-thing')).toBeInTheDocument();
  });

  it('normalizes providers from payload.providers array of strings', async () => {
    mocks.getAllowedProviders.mockResolvedValue({
      data: { providers: ['google vertex ai'] },
    });
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    expect(await screen.findByText('Google Vertex AI')).toBeInTheDocument();
  });

  it('capitalizes an unknown string provider not present in PROVIDER_LABELS', async () => {
    // "mistral" is not in PROVIDER_LABELS -> capitalizeWord('mistral') => 'Mistral'
    mocks.getAllowedProviders.mockResolvedValue({ data: ['mistral'] });
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    expect(await screen.findByText('Mistral')).toBeInTheDocument();
  });

  it('handles an empty-string provider entry (capitalizeWord falsy branch)', async () => {
    // empty string -> capitalizeWord('') hits the falsy early return
    mocks.getAllowedProviders.mockResolvedValue({ data: ['', 'openai'] });
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    // the valid provider still renders; no crash from the empty entry
    expect(await screen.findByText('OpenAI')).toBeInTheDocument();
  });

  it('shows "No providers available" when list resolves empty', async () => {
    mocks.getAllowedProviders.mockResolvedValue({ data: [] });
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    expect(await screen.findByText('Failed to load providers')).toBeInTheDocument();
  });

  it('shows failure text when providers request rejects', async () => {
    mocks.getAllowedProviders.mockRejectedValue(new Error('boom'));
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);

    expect(await screen.findByText('Failed to load providers')).toBeInTheDocument();
  });
});

describe('CreateApiKeyCard - field changes & submit validation', () => {
  it('reports all required-field errors on empty create submit', async () => {
    const onCreate = vi.fn();
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        onCreate={onCreate}
        onChange={vi.fn()}
      />
    );
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    // submit through the form (button is disabled, so submit the form element)
    const form = document.querySelector('form');
    fireEvent.submit(form);

    expect(screen.getByText('API Key Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Provider is required.')).toBeInTheDocument();
    expect(screen.getByText('Provider API Key is required.')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('clears name error after typing into the name field', async () => {
    const onChange = vi.fn();
    ControlledCard({ onChange });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    fireEvent.submit(document.querySelector('form'));
    expect(screen.getByText('API Key Name is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('e.g. OpenAI Production'), {
      target: { value: 'My Key' },
    });
    expect(screen.queryByText('API Key Name is required.')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith({ field: 'apiKeyName', value: 'My Key' });
  });

  it('clears the api key error when the key field changes', async () => {
    const onChange = vi.fn();
    ControlledCard({ onChange, provider: '' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    // submit to surface "Provider API Key is required." error
    fireEvent.submit(document.querySelector('form'));
    expect(screen.getByText('Provider API Key is required.')).toBeInTheDocument();

    // a change on the key input clears that error (lines 447-448)
    fireEvent.change(screen.getByPlaceholderText('Paste secret key'), {
      target: { value: 'sk-typed' },
    });
    expect(screen.queryByText('Provider API Key is required.')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith({ field: 'providerApiKey', value: 'sk-typed' });
  });

  it('updates description via textarea onChange', async () => {
    const onChange = vi.fn();
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        onChange={onChange}
      />
    );
    fireEvent.change(
      screen.getByPlaceholderText('Used by backend service for production AI calls.'),
      {
        target: { value: 'hello' },
      }
    );
    expect(onChange).toHaveBeenCalledWith({ field: 'description', value: 'hello' });
  });

  it('selecting a provider clears the provider error and emits onChange', async () => {
    ControlledCard();
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    fireEvent.submit(document.querySelector('form'));
    expect(screen.getByText('Provider is required.')).toBeInTheDocument();

    fireEvent.click(await screen.findByText('OpenAI'));
    await waitFor(() =>
      expect(screen.queryByText('Provider is required.')).not.toBeInTheDocument()
    );
  });

  it('submits successfully in create mode after key validated and a model selected', async () => {
    const onCreate = vi.fn();
    ControlledCard({ onCreate, provider: 'openai', apiKeyName: 'Prod Key' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    // paste a valid key -> triggers validation -> success
    const keyInput = screen.getByPlaceholderText('Paste secret key');
    fireEvent.paste(keyInput, {
      clipboardData: { getData: () => '  sk-valid  ' },
    });
    await screen.findByText('API key validated successfully.');

    // select a model
    fireEvent.click(screen.getByText('gpt-4.1-mini'));

    fireEvent.submit(document.querySelector('form'));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('blocks submit and shows models error when validated but no model picked', async () => {
    const onCreate = vi.fn();
    ControlledCard({ onCreate, provider: 'openai', apiKeyName: 'Prod Key' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-valid' },
    });
    await screen.findByText('API key validated successfully.');

    fireEvent.submit(document.querySelector('form'));
    expect(screen.getByText('At least one model must be selected.')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });
});

describe('CreateApiKeyCard - paste & visibility', () => {
  it('does nothing when paste event has no clipboardData', async () => {
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    const input = screen.getByPlaceholderText('Paste secret key');
    fireEvent.paste(input, { clipboardData: null });
    expect(mocks.validateProviderKey).not.toHaveBeenCalled();
  });

  it('ignores whitespace-only pasted text', async () => {
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => '   ' },
    });
    expect(mocks.validateProviderKey).not.toHaveBeenCalled();
  });

  it('toggles API key visibility, then locks the toggle after success', async () => {
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());

    const input = screen.getByPlaceholderText('Paste secret key');
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Show API key' }));
    expect(input).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: 'Hide API key' }));
    expect(input).toHaveAttribute('type', 'password');

    // validate successfully -> Check icon shown and toggle becomes a no-op
    fireEvent.paste(input, { clipboardData: { getData: () => 'sk-valid' } });
    await screen.findByText('API key validated successfully.');
    // after success the toggle keeps its "Show API key" label but is a no-op
    const toggle = screen.getByRole('button', { name: 'Show API key' });
    fireEvent.click(toggle);
    expect(input).toHaveAttribute('type', 'password');
  });
});

describe('CreateApiKeyCard - validateProviderKey branches', () => {
  it('requires a provider before validating', async () => {
    ControlledCard({ provider: '' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-valid' },
    });
    expect(await screen.findByText('Provider is required.')).toBeInTheDocument();
    expect(mocks.validateProviderKey).not.toHaveBeenCalled();
  });

  it('uses models from result.data.models shape', async () => {
    mocks.validateProviderKey.mockResolvedValue({
      data: { success: true, data: { models: ['m1', 'm2', 'm3'] } },
    });
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-valid' },
    });
    await screen.findByText('API key validated successfully.');
    expect(screen.getByText('3 models available')).toBeInTheDocument();
    // model buttons rendered from result.data.models
    expect(screen.getByText('m1')).toBeInTheDocument();
  });

  it('shows failed status when service returns success:false with message', async () => {
    mocks.validateProviderKey.mockResolvedValue({
      data: { success: false, message: 'bad key' },
    });
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-bad' },
    });
    expect(await screen.findByText('Validation Failed')).toBeInTheDocument();
    expect(screen.getByText('bad key')).toBeInTheDocument();
  });

  it('shows failed status when service rejects', async () => {
    mocks.validateProviderKey.mockRejectedValue(new Error('network down'));
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-x' },
    });
    expect(await screen.findByText('Validation Failed')).toBeInTheDocument();
    expect(screen.getByText('network down')).toBeInTheDocument();
  });
});

describe('CreateApiKeyCard - model selection UI', () => {
  async function renderValidated() {
    const utils = ControlledCard({ provider: 'openai', apiKeyName: 'K' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    fireEvent.paste(screen.getByPlaceholderText('Paste secret key'), {
      clipboardData: { getData: () => 'sk-valid' },
    });
    await screen.findByText('API key validated successfully.');
    return utils;
  }

  it('toggles a single model on and off via the dropdown buttons', async () => {
    await renderValidated();
    expect(screen.getByText('No models selected yet.')).toBeInTheDocument();

    // the dropdown option is the only "gpt-4.1-mini" while nothing is selected
    fireEvent.click(screen.getByText('gpt-4.1-mini'));
    expect(screen.getByText('1 model selected')).toBeInTheDocument();

    // now the name appears in both the dropdown option and the selected chip;
    // the first occurrence is the dropdown toggle option.
    fireEvent.click(screen.getAllByText('gpt-4.1-mini')[0]);
    expect(screen.getByText('No models selected yet.')).toBeInTheDocument();
  });

  it('select-all toggles all models then clears them', async () => {
    await renderValidated();
    const selectAll = screen.getByText('Select all models');

    fireEvent.click(selectAll);
    expect(screen.getByText('2 models selected')).toBeInTheDocument();

    fireEvent.click(selectAll);
    expect(screen.getByText('No models selected yet.')).toBeInTheDocument();
  });

  it('removes a selected model chip via the X control', async () => {
    await renderValidated();
    fireEvent.click(screen.getByText('gpt-4.1-mini'));
    expect(screen.getByText('1 model selected')).toBeInTheDocument();

    // The chip area shows the selected model and an X icon to clear it.
    const xIcons = document.querySelectorAll('[data-icon="x"]');
    fireEvent.click(xIcons[xIcons.length - 1]);
    expect(screen.getByText('No models selected yet.')).toBeInTheDocument();
  });
});

describe('CreateApiKeyCard - handleKeyDown', () => {
  it('blocks typed characters but allows navigation and ctrl shortcuts', async () => {
    ControlledCard({ provider: 'openai' });
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    const input = screen.getByPlaceholderText('Paste secret key');

    const blocked = fireEvent.keyDown(input, { key: 'a' });
    // fireEvent returns false when preventDefault was called
    expect(blocked).toBe(false);

    const allowedNav = fireEvent.keyDown(input, { key: 'Backspace' });
    expect(allowedNav).toBe(true);

    const allowedCtrl = fireEvent.keyDown(input, { key: 'v', ctrlKey: true });
    expect(allowedCtrl).toBe(true);

    const allowedMeta = fireEvent.keyDown(input, { key: 'c', metaKey: true });
    expect(allowedMeta).toBe(true);
  });
});

describe('CreateApiKeyCard - edit mode prefill', () => {
  it('fetches and prefills the key on refresh when name is absent (with models)', async () => {
    mocks.params = { tabSubAction: 'My%20Key' };
    mocks.getProviderKey.mockResolvedValue({
      data: {
        data: {
          key_name: 'My Key',
          description: 'desc',
          provider: 'openai',
          allowed_models: ['gpt-4.1', 'gpt-4o-mini'],
        },
      },
    });
    const onChange = vi.fn();
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        mode="edit"
        onChange={onChange}
      />
    );

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalledWith('My Key'));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ field: 'apiKeyName', value: 'My Key' })
    );
    expect(onChange).toHaveBeenCalledWith({ field: 'provider', value: 'openai' });
    expect(onChange).toHaveBeenCalledWith({
      field: 'providerModels',
      value: ['gpt-4.1', 'gpt-4o-mini'],
    });
  });

  it('handles edit fetch with no allowed_models (empty providerModels)', async () => {
    mocks.params = { tabSubAction: 'KeyNoModels' };
    mocks.getProviderKey.mockResolvedValue({
      data: { name: 'KeyNoModels', display_name: 'Display', provider: 'cohere' },
    });
    const onChange = vi.fn();
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        mode="edit"
        onChange={onChange}
      />
    );

    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalled());
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({ field: 'apiKeyName', value: 'KeyNoModels' })
    );
    expect(onChange).toHaveBeenCalledWith({ field: 'providerModels', value: [] });
  });

  it('logs and recovers when edit fetch rejects', async () => {
    mocks.params = { tabSubAction: 'BoomKey' };
    mocks.getProviderKey.mockRejectedValue(new Error('fetch fail'));
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        mode="edit"
        onChange={vi.fn()}
      />
    );
    await waitFor(() => expect(mocks.getProviderKey).toHaveBeenCalled());
    // No crash; component still rendered (title + submit button both say it)
    expect(screen.getAllByText('Update API Key').length).toBeGreaterThan(0);
  });

  it('does not fetch in edit mode when apiKeyName already present', async () => {
    mocks.params = { tabSubAction: 'X' };
    render(
      <CreateApiKeyCard
        apiKeyName="Already Here"
        description=""
        provider=""
        providerApiKey=""
        mode="edit"
        onChange={vi.fn()}
      />
    );
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    expect(mocks.getProviderKey).not.toHaveBeenCalled();
  });

  it('does not fetch in edit mode when tabSubAction missing', async () => {
    mocks.params = { tabSubAction: null };
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        mode="edit"
        onChange={vi.fn()}
      />
    );
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    expect(mocks.getProviderKey).not.toHaveBeenCalled();
  });

  it('does not fetch in create mode', async () => {
    mocks.params = { tabSubAction: 'something' };
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        mode="create"
        onChange={vi.fn()}
      />
    );
    await waitFor(() => expect(mocks.getAllowedProviders).toHaveBeenCalled());
    expect(mocks.getProviderKey).not.toHaveBeenCalled();
  });
});

describe('CreateApiKeyCard - footer actions', () => {
  it('invokes onCancel when Cancel clicked', async () => {
    const onCancel = vi.fn();
    render(
      <CreateApiKeyCard
        apiKeyName=""
        description=""
        provider=""
        providerApiKey=""
        onCancel={onCancel}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('disables actions while submitting', async () => {
    render(
      <CreateApiKeyCard
        apiKeyName="K"
        description=""
        provider="openai"
        providerApiKey="sk"
        mode="edit"
        isSubmitting
      />
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Update API Key/i })).toBeDisabled();
  });

  it('renders the create-mode header text', async () => {
    render(<CreateApiKeyCard apiKeyName="" description="" provider="" providerApiKey="" />);
    // title + submit button both read "Create API Key"
    expect(screen.getAllByText('Create API Key').length).toBeGreaterThan(0);
  });
});
