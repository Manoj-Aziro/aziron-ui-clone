import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AddNodeDialog } from '../comp/AddNodeDialog';

vi.mock('../NodePalette', () => ({
  NodePalette: (props) => <div data-testid="node-palette">{JSON.stringify(props)}</div>,
}));

describe('AddNodeDialog', () => {
  const onClose = vi.fn();
  const onSearchChange = vi.fn();
  const onNodeSelect = vi.fn();

  const baseProps = {
    isOpen: true,
    onClose,
    agents: [{ id: 'a1' }],
    toolCategories: [{ name: 'cat' }],
    vaults: [{ key: 'v1' }],
    knowledgeHub: [{ id: 'k1' }],
    isLoadingAgents: false,
    isLoadingTools: false,
    isLoadingVaults: false,
    isLoadingKnowledgeHub: false,
    agentError: null,
    toolError: null,
    vaultError: null,
    knowledgeHubError: null,
    searchQuery: '',
    onSearchChange,
    onNodeSelect,
  };

  it('renders dialog title and passes palette props', () => {
    render(<AddNodeDialog {...baseProps} />);

    expect(screen.getByText('Node Palette')).toBeInTheDocument();
    expect(screen.getByTestId('node-palette')).toBeInTheDocument();
  });

  it('updates search input and forwards query changes', () => {
    render(<AddNodeDialog {...baseProps} />);

    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: 'agent' } });
    expect(onSearchChange).toHaveBeenCalledWith('agent');
  });
});
