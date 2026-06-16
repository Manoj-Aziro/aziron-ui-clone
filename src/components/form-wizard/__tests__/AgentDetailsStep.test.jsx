import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

vi.mock('@/components/ui/sidebar', () => ({
  useSidebar: () => ({ isMobile: false }),
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children, disabled }) => (
    <select
      data-testid="mock-select"
      disabled={disabled}
      value={value || ''}
      onChange={(event) => onValueChange?.(event.target.value)}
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

vi.mock('@/components/ui/slider', () => ({
  Slider: ({ value, onValueChange, 'aria-label': ariaLabel }) => (
    <button
      type="button"
      aria-label={ariaLabel}
      data-value={value?.[0]}
      onClick={() => onValueChange?.([0.42])}
    >
      slider
    </button>
  ),
}));

const MODELS_RESPONSE = {
  data: {
    data: {
      openai: [{ models: ['gpt-4'] }],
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
    apiClient.get.mockResolvedValue(MODELS_RESPONSE);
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
});
