import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuRadioGroup: ({ children, onValueChange }) => (
    <div>
      {children}
      <button type="button" onClick={() => onValueChange?.('__none__')}>
        select-none
      </button>
      <button type="button" onClick={() => onValueChange?.('db-2')}>
        select-db-2
      </button>
    </div>
  ),
  DropdownMenuRadioItem: ({ children }) => <div>{children}</div>,
}));

import DatabaseSelector from '../database-selector';

describe('DatabaseSelector', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('renders selected entry state and handles unselect/select actions', () => {
    const onSelectDatabase = vi.fn();

    render(
      <DatabaseSelector
        selectedDatabase="db-1"
        onSelectDatabase={onSelectDatabase}
        options={[
          { id: 'db-1', name: 'Main DB' },
          { id: 'db-2', name: 'Analytics DB' },
        ]}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'Main DB' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'select-none' }));
    fireEvent.click(screen.getByRole('button', { name: 'select-db-2' }));

    expect(onSelectDatabase).toHaveBeenNthCalledWith(1, '');
    expect(onSelectDatabase).toHaveBeenNthCalledWith(2, 'db-2');
  });

  it('shows loading state and disabled trigger when loading without options', () => {
    render(
      <DatabaseSelector selectedDatabase="" onSelectDatabase={vi.fn()} options={[]} isLoading />
    );

    expect(screen.getByRole('button', { name: 'Loading databases...' })).toBeDisabled();
    expect(screen.getAllByText('Loading databases...').length).toBeGreaterThan(0);
  });

  it('shows no database available state when options are empty and not loading', () => {
    render(
      <DatabaseSelector
        selectedDatabase=""
        onSelectDatabase={vi.fn()}
        options={[]}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'No databases' })).toBeInTheDocument();
    expect(screen.getByText('No databases available')).toBeInTheDocument();
  });

  it('uses unselected fallback value and executes menu close blur callback path', () => {
    vi.useFakeTimers();

    render(
      <DatabaseSelector
        selectedDatabase=""
        onSelectDatabase={vi.fn()}
        options={[{ id: 'db-1', name: 'Main DB' }]}
        isLoading={false}
      />
    );

    expect(screen.getByRole('button', { name: 'Select a database' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'open-menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'close-menu' }));
    vi.runAllTimers();
  });
});
