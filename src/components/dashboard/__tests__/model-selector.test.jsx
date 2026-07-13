import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_k, fallback) => fallback ?? _k }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }) => <div>{children}</div>,
  DropdownMenuLabel: ({ children }) => <div>{children}</div>,
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuRadioGroup: ({ children, onValueChange }) => (
    <div>
      {children}
      <button type="button" onClick={() => onValueChange?.('gpt-4')}>
        select-gpt4
      </button>
    </div>
  ),
  DropdownMenuRadioItem: ({ children }) => <div>{children}</div>,
}));

import ModelSelector from '../model-selector';

const modelSections = [
  { provider: 'openai', providerLabel: 'OpenAI', models: ['gpt-4', 'gpt-4o-mini'] },
  { provider: 'anthropic', providerLabel: 'Anthropic', models: [] },
];

describe('ModelSelector', () => {
  it('renders selected model title and supports model selection callback', () => {
    const onSelectModel = vi.fn();

    render(
      <ModelSelector
        selectedModel="gpt-4o-mini"
        onSelectModel={onSelectModel}
        modelSections={modelSections}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'gpt-4o-mini' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'select-gpt4' }));
    expect(onSelectModel).toHaveBeenCalledWith('gpt-4');
  });

  it('shows loading state and disables trigger when no options', () => {
    render(
      <ModelSelector
        selectedModel=""
        onSelectModel={vi.fn()}
        modelSections={[{ provider: 'x', providerLabel: 'X', models: [] }]}
        isLoading
      />
    );

    expect(screen.getByRole('button', { name: 'Loading models...' })).toBeDisabled();
    expect(screen.getAllByText('Loading models...').length).toBeGreaterThan(0);
  });

  it('shows no models available state when not loading and options are empty', () => {
    render(
      <ModelSelector
        selectedModel=""
        onSelectModel={vi.fn()}
        modelSections={[{ provider: 'none', providerLabel: 'None', models: [] }]}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'No models' })).toBeInTheDocument();
    expect(screen.getByText('No models available')).toBeInTheDocument();
  });

  it('shows select model label when options exist and no model is selected', () => {
    render(
      <ModelSelector
        selectedModel=""
        onSelectModel={vi.fn()}
        modelSections={modelSections}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'Select a model' })).toBeInTheDocument();
  });
});
