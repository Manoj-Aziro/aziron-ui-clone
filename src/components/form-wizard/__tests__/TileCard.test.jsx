import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TileCard } from '../TileCard';

describe('TileCard', () => {
  const onOpenDialog = vi.fn();
  const onDeleteConfiguration = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const toolTile = {
    type: 'tool_category',
    category_name: 'web_scraping',
    display_name: 'Web Scraping',
    item_count: 2,
    icon_base64: undefined,
  };

  it('renders an unselected tool tile with plural tools label and falls back to icon initial', () => {
    render(
      <TileCard
        tile={toolTile}
        isSelected={false}
        onOpenDialog={onOpenDialog}
        onDeleteConfiguration={onDeleteConfiguration}
      />
    );

    expect(screen.getByText('Web Scraping')).toBeInTheDocument();
    expect(screen.getByText('2', { exact: false })).toBeInTheDocument();
    // fallback icon initial "W"
    expect(screen.getByText('W')).toBeInTheDocument();

    // unselected, non-vaults => configure (create) action visible
    const configureBtn = screen.getByTestId('configure-tile-web_scraping');
    fireEvent.click(configureBtn);
    expect(onOpenDialog).toHaveBeenCalledWith(toolTile, 'create');
  });

  it('uses formatLabel when display_name missing and singular tool label', () => {
    render(
      <TileCard
        tile={{ ...toolTile, display_name: undefined, item_count: 1 }}
        onOpenDialog={onOpenDialog}
      />
    );

    expect(screen.getByText('Web Scraping')).toBeInTheDocument();
    expect(screen.getByText(/1\s+tool$/)).toBeInTheDocument();
  });

  it('renders selected tool tile with edit and remove actions and triggers handlers', () => {
    render(
      <TileCard
        tile={toolTile}
        isSelected
        onOpenDialog={onOpenDialog}
        onDeleteConfiguration={onDeleteConfiguration}
      />
    );

    fireEvent.click(screen.getByTestId('edit-tile-web_scraping'));
    expect(onOpenDialog).toHaveBeenCalledWith(toolTile, 'edit');

    fireEvent.click(screen.getByTestId('remove-tile-web_scraping'));
    expect(onDeleteConfiguration).toHaveBeenCalledTimes(1);

    // selected check badge present
    expect(document.querySelector('.bg-emerald-500')).toBeInTheDocument();
  });

  it('renders an image when icon_base64 is provided', () => {
    render(
      <TileCard
        tile={{ ...toolTile, icon_base64: 'data:image/png;base64,abc' }}
        onOpenDialog={onOpenDialog}
      />
    );

    const img = screen.getByAltText('web_scraping icon');
    expect(img).toHaveAttribute('src', 'data:image/png;base64,abc');
  });

  it('renders a vaults tile with select action even when selected', () => {
    const vaultTile = {
      type: 'vaults',
      category_name: 'secrets',
      display_name: 'Secrets',
      item_count: 1,
    };

    render(<TileCard tile={vaultTile} isSelected onOpenDialog={onOpenDialog} />);

    // singular vault label
    expect(screen.getByText(/1\s+vault$/)).toBeInTheDocument();

    const selectBtn = screen.getByTestId('configure-tile-secrets');
    expect(selectBtn).toHaveAttribute('aria-label', 'Select Secrets');
    fireEvent.click(selectBtn);
    expect(onOpenDialog).toHaveBeenCalledWith(vaultTile, 'select');
  });

  it('renders plural vaults label for vaults tile with multiple items', () => {
    const vaultTile = {
      type: 'vaults',
      category_name: 'secrets',
      display_name: 'Secrets',
      item_count: 3,
    };

    render(<TileCard tile={vaultTile} onOpenDialog={onOpenDialog} />);
    expect(screen.getByText(/3\s+vaults$/)).toBeInTheDocument();
  });
});
