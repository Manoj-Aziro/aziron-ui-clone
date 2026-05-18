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

vi.mock('@/components/ui/dropdown-menu', () => {
  let toolSelectorOnValueChange;

  return {
    DropdownMenu: ({ children, onOpenChange }) => (
      <div>
        {children}
        <button type="button" onClick={() => onOpenChange?.(true)}>
          open-menu
        </button>
        <button type="button" onClick={() => onOpenChange?.(false)}>
          close-menu
        </button>
      </div>
    ),
    DropdownMenuTrigger: ({ children }) => <div>{children}</div>,
    DropdownMenuContent: ({ children }) => <div>{children}</div>,
    DropdownMenuLabel: ({ children }) => <div>{children}</div>,
    DropdownMenuSeparator: () => <hr />,
    DropdownMenuRadioGroup: ({ children, onValueChange }) => {
      toolSelectorOnValueChange = onValueChange;
      return (
        <div>
          {children}
          <button type="button" onClick={() => onValueChange?.('calculator')}>
            select-calculator
          </button>
        </div>
      );
    },
    DropdownMenuRadioItem: ({ children, value, onSelect }) => (
      <div>
        {children}
        <button
          type="button"
          onClick={(event) => {
            onSelect?.(event);
            toolSelectorOnValueChange?.(value);
          }}
        >
          click-item-{value}
        </button>
      </div>
    ),
  };
});

import ToolSelector from '../tool-selector';

const categories = [
  {
    category: 'math',
    categoryLabel: 'Math',
    tools: [
      { value: 'calculator', label: 'Calculator', description: 'Compute values' },
      { value: 'noop', label: 'Noop' },
    ],
  },
  {
    category: 'search',
    categoryLabel: 'Search',
    tools: [],
  },
];

describe('ToolSelector', () => {
  it('renders selected tool state, supports selection and keeps deselect on repeated click', () => {
    const onSelectTool = vi.fn();

    render(
      <ToolSelector
        selectedTool="calculator"
        onSelectTool={onSelectTool}
        categories={categories}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'Calculator' })).toBeInTheDocument();
    expect(screen.getByText('Compute values')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'select-calculator' }));
    fireEvent.click(screen.getByRole('button', { name: 'click-item-calculator' }));

    expect(onSelectTool).toHaveBeenNthCalledWith(1, 'calculator');
    expect(onSelectTool).toHaveBeenNthCalledWith(2, '');
    expect(onSelectTool).toHaveBeenCalledTimes(2);
  });

  it('shows loading and disabled state with no options', () => {
    render(
      <ToolSelector
        selectedTool=""
        onSelectTool={vi.fn()}
        categories={[{ category: 'none', categoryLabel: 'None', tools: [] }]}
        isLoading
      />
    );

    expect(screen.getByRole('button', { name: 'Loading tools...' })).toBeDisabled();
    expect(screen.getAllByText('Loading tools...').length).toBeGreaterThan(0);
  });

  it('shows no tools available when empty and not loading', () => {
    render(
      <ToolSelector
        selectedTool="unknown-tool"
        onSelectTool={vi.fn()}
        categories={[{ category: 'none', categoryLabel: 'None', tools: [] }]}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'No tools' })).toBeInTheDocument();
    expect(screen.getByText('No tools available')).toBeInTheDocument();
  });

  it('shows select tool label for available categories without selection and handles close callback', () => {
    vi.useFakeTimers();

    render(
      <ToolSelector
        selectedTool=""
        onSelectTool={vi.fn()}
        categories={categories}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'Select a tool' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'open-menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'close-menu' }));
    vi.runAllTimers();
    vi.useRealTimers();
  });
});
