import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AgentSidebarContext, useAgentSidebar } from '../useAgentSidebar';

function Consumer() {
  const value = useAgentSidebar();

  return (
    <div>
      <span data-testid="selected-agent">
        {value.selectedAgent ? value.selectedAgent.id : 'none'}
      </span>
      <span data-testid="open-flag">{String(value.isAgentSidebarOpen)}</span>
      <button type="button" onClick={() => value.openCreateAgentDialog()}>
        open-create
      </button>
      <button type="button" onClick={() => value.selectAgent({ id: 'selected' })}>
        select
      </button>
      <button type="button" onClick={() => value.clearAgentSelection()}>
        clear
      </button>
      <button type="button" onClick={() => value.setLeftSidebarOpen(false)}>
        close-left
      </button>
    </div>
  );
}

describe('useAgentSidebar hook', () => {
  it('returns safe defaults and warns in DEV without provider', () => {
    vi.stubEnv('DEV', true);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<Consumer />);

    expect(screen.getByTestId('selected-agent')).toHaveTextContent('none');
    expect(screen.getByTestId('open-flag')).toHaveTextContent('false');
    expect(warnSpy).toHaveBeenCalledWith(
      'useAgentSidebar called without AppLayout provider context.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'select' }));
    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'open-create' }));
    fireEvent.click(screen.getByRole('button', { name: 'close-left' }));

    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('does not warn without provider when DEV is false', () => {
    vi.stubEnv('DEV', false);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<Consumer />);
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('returns provider context when available', () => {
    const provided = {
      selectedAgent: { id: 'agent-42' },
      isAgentSidebarOpen: true,
      selectAgent: vi.fn(),
      clearAgentSelection: vi.fn(),
      openCreateAgentDialog: vi.fn(),
      rightSidebarContainerRef: { current: {} },
      leftSidebarOpen: false,
      setLeftSidebarOpen: vi.fn(),
    };

    render(
      <AgentSidebarContext.Provider value={provided}>
        <Consumer />
      </AgentSidebarContext.Provider>
    );

    expect(screen.getByTestId('selected-agent')).toHaveTextContent('agent-42');
    expect(screen.getByTestId('open-flag')).toHaveTextContent('true');
  });
});
