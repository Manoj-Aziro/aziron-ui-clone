import { useContext } from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FlowModeProvider } from '../FlowModeProvider';
import { FlowBuilderContext } from '../FlowBuilderContext';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  routeFlowId: 'flow-123',
  locationState: {},
  dispatch: vi.fn(),
  selectorState: { flowChat: { chats: {} }, flowBuilder: { selectedNode: null } },
  selectedAgent: null,
  selectAgent: vi.fn(),
  clearAgentSelection: vi.fn(),
  setLeftSidebarOpen: vi.fn(),
  isMobile: false,
  getAgents: vi.fn(),
  getFlow: vi.fn(),
  createFlow: vi.fn(),
  updateFlow: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ flowId: mocks.routeFlowId }),
  useLocation: () => ({ state: mocks.locationState }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => ({
    selectedAgent: mocks.selectedAgent,
    selectAgent: mocks.selectAgent,
    clearAgentSelection: mocks.clearAgentSelection,
    setLeftSidebarOpen: mocks.setLeftSidebarOpen,
  }),
}));

vi.mock('@/components/ui/sidebar', () => ({
  useSidebar: () => ({ isMobile: mocks.isMobile }),
}));

vi.mock('@/services/apiService', () => ({
  getAgents: (...a) => mocks.getAgents(...a),
  getFlow: (...a) => mocks.getFlow(...a),
  createFlow: (...a) => mocks.createFlow(...a),
  updateFlow: (...a) => mocks.updateFlow(...a),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (selector) => selector(mocks.selectorState),
}));

vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: (p) => ({ type: 'sendFlowMessage', payload: p }),
}));

vi.mock('@/components/flow-builder/normalizers', () => ({
  unwrapFlowPayload: (p) => p?.data ?? p,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setPageMode: (m) => ({ type: 'setPageMode', payload: m }),
  setBuilderSidebarTab: (t) => ({ type: 'setBuilderSidebarTab', payload: t }),
  resetFlowBuilder: () => ({ type: 'resetFlowBuilder' }),
  selectSelectedNode: (state) => state.flowBuilder.selectedNode,
}));

let captured = null;
function Capture() {
  captured = useContext(FlowBuilderContext);
  return <div data-testid="capture">{captured?.mode}</div>;
}

const renderProvider = (mode) =>
  render(
    <FlowModeProvider mode={mode}>
      <Capture />
    </FlowModeProvider>
  );

beforeEach(() => {
  captured = null;
  mocks.routeFlowId = 'flow-123';
  mocks.locationState = {};
  mocks.selectedAgent = null;
  mocks.isMobile = false;
  mocks.selectorState = { flowChat: { chats: {} }, flowBuilder: { selectedNode: null } };
  mocks.getAgents.mockReset();
  mocks.getFlow.mockReset();
  mocks.createFlow.mockReset();
  mocks.updateFlow.mockReset();
});

describe('FlowModeProvider', () => {
  it('provides context value in edit mode and dispatches initial page mode', () => {
    renderProvider('edit');
    expect(screen.getByTestId('capture')).toHaveTextContent('edit');
    expect(captured.flowId).toBe('flow-123');
    expect(typeof captured.onSubmit).toBe('function');
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('selects flow chat agent for edit mode on desktop', async () => {
    renderProvider('edit');
    await waitFor(() => expect(mocks.selectAgent).toHaveBeenCalled());
  });

  it('loads the flow creator agent in create mode', async () => {
    mocks.getAgents.mockResolvedValue({
      data: [{ id: 'a1', isFlow: true, name: 'Flow Builder', provider: 'flow' }],
    });
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
    expect(captured.isCreatePage).toBe(true);
    expect(typeof captured.onOpenAIChat).toBe('function');
  });

  it('handles a getAgents failure gracefully', async () => {
    mocks.getAgents.mockRejectedValue(new Error('boom'));
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
  });

  it('disables submit in execute_only mode', () => {
    renderProvider('execute_only');
    expect(captured.onSubmit).toBeNull();
    expect(captured.canEnterEditMode).toBe(false);
  });

  it('submits a create payload and navigates', async () => {
    mocks.getAgents.mockResolvedValue({ data: [] });
    mocks.createFlow.mockResolvedValue({ data: { id: 'new-flow' } });
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
    await act(async () => {
      await captured.onSubmit({ name: 'New' });
    });
    expect(mocks.createFlow).toHaveBeenCalled();
    expect(mocks.navigate).toHaveBeenCalledWith('/flows/new-flow', expect.any(Object));
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('toasts on create failure', async () => {
    mocks.getAgents.mockResolvedValue({ data: [] });
    mocks.createFlow.mockRejectedValue(new Error('create fail'));
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
    await act(async () => {
      await captured.onSubmit({ name: 'New' });
    });
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('submits an update in edit mode', async () => {
    mocks.updateFlow.mockResolvedValue({ data: { latest_version: 4 } });
    renderProvider('edit');
    await act(async () => {
      await captured.onSubmit({ name: 'Updated' }, { saveAsNewVersion: true });
    });
    expect(mocks.updateFlow).toHaveBeenCalledWith(
      'flow-123',
      expect.objectContaining({ save_as_new_version: true })
    );
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('handleFlowExecute toasts when no saved flow', () => {
    mocks.routeFlowId = undefined;
    renderProvider('edit');
    act(() => captured.onExecute());
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('handleFlowExecute selects the chat agent when a flow exists', () => {
    renderProvider('edit');
    mocks.selectAgent.mockClear();
    act(() => captured.onExecute());
    expect(mocks.selectAgent).toHaveBeenCalled();
  });

  it('updates selected version via onSelectedVersionChange', () => {
    renderProvider('edit');
    act(() => captured.onSelectedVersionChange('7'));
    act(() => captured.onSelectedVersionChange(''));
    expect(captured.mode).toBe('edit');
  });

  it('loads a generated flow and exposes generated-flow handlers in create mode', async () => {
    mocks.getAgents.mockResolvedValue({
      data: [{ id: 'creator-1', isFlow: true, name: 'Flow Builder', provider: 'flow' }],
    });
    mocks.getFlow.mockResolvedValue({
      data: { id: 'gen-flow-1', name: 'Generated', latest_version: 1 },
    });
    mocks.selectorState = {
      flowChat: {
        chats: { 'creator-1': { flowExecution: { generatedFlowId: 'gen-flow-1' } } },
      },
      flowBuilder: { selectedNode: { id: 'n1' } },
    };
    renderProvider('create');
    await waitFor(() => expect(mocks.getFlow).toHaveBeenCalledWith('gen-flow-1'));
    await waitFor(() => expect(captured.generatedFlowExecuteAgent).toBeTruthy());

    act(() => captured.onGeneratedFlowExecute());
    expect(mocks.dispatch).toHaveBeenCalled();

    act(() => captured.onOpenAIChat());
    expect(mocks.selectAgent).toHaveBeenCalled();
  });

  it('toasts when loading the generated flow fails', async () => {
    mocks.getAgents.mockResolvedValue({
      data: [{ id: 'creator-1', isFlow: true, name: 'Flow Builder', provider: 'flow' }],
    });
    mocks.getFlow.mockRejectedValue(new Error('load fail'));
    mocks.selectorState = {
      flowChat: {
        chats: { 'creator-1': { flowExecution: { generatedFlowId: 'gen-flow-2' } } },
      },
      flowBuilder: { selectedNode: null },
    };
    renderProvider('create');
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
  });

  it('handleFlowExecute opens the AI chat in create mode', async () => {
    mocks.getAgents.mockResolvedValue({
      data: [{ id: 'creator-1', isFlow: true, name: 'Flow Builder', provider: 'flow' }],
    });
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
    mocks.selectAgent.mockClear();
    act(() => captured.onExecute());
    expect(mocks.selectAgent).toHaveBeenCalled();
  });

  it('resolves a single flow agent without keyword match', async () => {
    mocks.getAgents.mockResolvedValue({
      data: [{ id: 'only', isFlow: true, name: 'Plain', config: { quick_prompts: ['a'] } }],
    });
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
    await waitFor(() => expect(captured.onOpenAIChat).toBeTruthy());
  });

  it('resolves a flow agent by provider when multiple non-keyword agents', async () => {
    mocks.getAgents.mockResolvedValue({
      data: [
        { id: 'p1', isFlow: true, name: 'Alpha', provider: 'other' },
        { id: 'p2', isFlow: true, name: 'Beta', provider: 'flow' },
      ],
    });
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
  });

  it('returns no creator agent when no flow agents exist', async () => {
    mocks.getAgents.mockResolvedValue({ data: [{ id: 'x', isFlow: false }] });
    renderProvider('create');
    await waitFor(() => expect(mocks.getAgents).toHaveBeenCalled());
    expect(captured.generatedFlowExecuteAgent).toBeNull();
  });

  it('forces view mode when the loaded flow is read-only', async () => {
    renderProvider('edit');
    await act(async () => {
      captured.onHeaderConfigChange({ flowReadOnly: true });
    });
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'setPageMode', payload: 'view' });
    expect(captured.canEnterEditMode).toBe(false);
  });

  it('clears agent selection when selected flow agent does not match the route', async () => {
    mocks.selectedAgent = { id: 'other-flow', isFlow: true };
    mocks.routeFlowId = 'flow-123';
    renderProvider('edit');
    await waitFor(() => expect(mocks.clearAgentSelection).toHaveBeenCalled());
  });

  it('does not auto-select the chat agent on mobile', async () => {
    mocks.isMobile = true;
    mocks.selectAgent.mockClear();
    renderProvider('edit');
    // selectAgent should not be auto-invoked when mobile
    await waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
    expect(mocks.selectAgent).not.toHaveBeenCalled();
  });

  it('toasts on update failure in edit mode', async () => {
    mocks.updateFlow.mockRejectedValue(new Error('update fail'));
    renderProvider('edit');
    await act(async () => {
      await captured.onSubmit({ name: 'Updated' }, { saveAsNewVersion: false });
    });
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('reads preloaded version from location state', () => {
    mocks.locationState = { flowData: { latest_version: 9 }, pageMode: 'edit' };
    renderProvider('edit');
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'setPageMode', payload: 'edit' });
  });
});
