import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TileCard } from '../TileCard';

describe('TileCard (coverage)', () => {
  const baseTile = {
    type: 'tools',
    category_name: 'communication_tools',
    item_count: 3,
  };

  it('renders unselected tool tile with formatted label and plural "tools"', () => {
    const onOpenDialog = vi.fn();
    render(<TileCard tile={baseTile} onOpenDialog={onOpenDialog} />);

    // formatLabel turns "communication_tools" into "Communication Tools"
    expect(screen.getByText('Communication Tools')).toBeInTheDocument();
    expect(screen.getByText('3 tools')).toBeInTheDocument();

    // unselected => no check badge, no edit/remove buttons
    expect(
      screen.queryByTestId('edit-tile-communication_tools')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('remove-tile-communication_tools')
    ).not.toBeInTheDocument();

    // configure button present for unselected non-vault tile
    const configure = screen.getByTestId('configure-tile-communication_tools');
    expect(configure).toHaveAttribute('aria-label', 'Configure Communication Tools');
    fireEvent.click(configure);
    expect(onOpenDialog).toHaveBeenCalledWith(baseTile, 'create');
  });

  it('prefers display_name over formatted category_name and uses singular "tool"', () => {
    const tile = {
      ...baseTile,
      display_name: 'My Display Name',
      item_count: 1,
    };
    render(<TileCard tile={tile} onOpenDialog={vi.fn()} />);

    expect(screen.getByText('My Display Name')).toBeInTheDocument();
    expect(screen.getByText('1 tool')).toBeInTheDocument();
  });

  it('renders selected non-vault tile with check badge, edit and remove buttons', () => {
    const onOpenDialog = vi.fn();
    const onDeleteConfiguration = vi.fn();
    render(
      <TileCard
        tile={baseTile}
        isSelected
        onOpenDialog={onOpenDialog}
        onDeleteConfiguration={onDeleteConfiguration}
      />
    );

    const card = screen.getByTestId('tool-tile-card-communication_tools');
    // selected styling branch applied
    expect(card.className).toContain('border-emerald-500/60');

    const edit = screen.getByTestId('edit-tile-communication_tools');
    expect(edit).toHaveAttribute('aria-label', 'Edit Communication Tools');
    fireEvent.click(edit);
    expect(onOpenDialog).toHaveBeenCalledWith(baseTile, 'edit');

    const remove = screen.getByTestId('remove-tile-communication_tools');
    expect(remove).toHaveAttribute('aria-label', 'Remove Communication Tools');
    fireEvent.click(remove);
    expect(onDeleteConfiguration).toHaveBeenCalledTimes(1);

    // configure button hidden when selected non-vault
    expect(
      screen.queryByTestId('configure-tile-communication_tools')
    ).not.toBeInTheDocument();
  });

  it('renders vault tile with singular "vault" and select action even when selected', () => {
    const onOpenDialog = vi.fn();
    const tile = {
      type: 'vaults',
      category_name: 'secret_vaults',
      item_count: 1,
    };
    render(<TileCard tile={tile} isSelected onOpenDialog={onOpenDialog} />);

    expect(screen.getByText('1 vault')).toBeInTheDocument();

    // even though selected, vault tile shows configure/select (not edit/remove)
    expect(
      screen.queryByTestId('edit-tile-secret_vaults')
    ).not.toBeInTheDocument();

    const configure = screen.getByTestId('configure-tile-secret_vaults');
    expect(configure).toHaveAttribute('aria-label', 'Select Secret Vaults');
    fireEvent.click(configure);
    expect(onOpenDialog).toHaveBeenCalledWith(tile, 'select');
  });

  it('uses plural "vaults" when vault item_count is not 1', () => {
    const tile = {
      type: 'vaults',
      category_name: 'secret_vaults',
      item_count: 2,
    };
    render(<TileCard tile={tile} onOpenDialog={vi.fn()} />);
    expect(screen.getByText('2 vaults')).toBeInTheDocument();
  });

  it('renders an icon image when icon_base64 is provided', () => {
    const tile = {
      ...baseTile,
      icon_base64: 'data:image/png;base64,AAAA',
    };
    render(<TileCard tile={tile} onOpenDialog={vi.fn()} />);

    const img = screen.getByAltText('communication_tools icon');
    expect(img).toHaveAttribute('src', 'data:image/png;base64,AAAA');
  });

  it('renders fallback initial from display_name when no icon_base64', () => {
    const tile = {
      type: 'tools',
      category_name: 'communication_tools',
      display_name: 'zeta tools',
      item_count: 0,
    };
    render(<TileCard tile={tile} onOpenDialog={vi.fn()} />);
    // first letter of display_name, uppercased
    expect(screen.getByText('Z')).toBeInTheDocument();
  });

  it('renders fallback initial from category_name when no icon and no display_name', () => {
    const tile = {
      type: 'tools',
      category_name: 'alpha_tools',
      item_count: 5,
    };
    render(<TileCard tile={tile} onOpenDialog={vi.fn()} />);
    expect(screen.getByText('A')).toBeInTheDocument();
  });
});
