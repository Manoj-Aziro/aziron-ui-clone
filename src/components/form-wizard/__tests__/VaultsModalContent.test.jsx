import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { VaultsModalContent } from '../VaultsModalContent';

describe('VaultsModalContent', () => {
  it('renders empty state when no vaults exist', () => {
    render(
      <VaultsModalContent
        items={[]}
        selectedVaultKeys={[]}
        onToggleSelection={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('No vaults available yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save selection (0 selected)' })).toBeInTheDocument();
  });

  it('toggles selections and triggers footer actions', () => {
    const onToggleSelection = vi.fn();
    const onSave = vi.fn();
    const onCancel = vi.fn();

    render(
      <VaultsModalContent
        items={[{ key: 'vault-a' }, { key: 'vault-b' }]}
        selectedVaultKeys={['vault-a']}
        onToggleSelection={onToggleSelection}
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    expect(onToggleSelection).toHaveBeenCalledWith('vault-a', false);
    expect(onToggleSelection).toHaveBeenCalledWith('vault-b', true);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save selection (1 selected)' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
