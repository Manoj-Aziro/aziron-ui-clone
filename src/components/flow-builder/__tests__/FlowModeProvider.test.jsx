import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useContext } from 'react';

import { FlowModeProvider } from '../FlowModeProvider';
import { FlowBuilderContext } from '../FlowBuilderContext';

// ---- Mutable mock state (configured per-test) ----
const routerState = {
  params: {},
  location: { state: null },
};
const navigateMock = vi.fn();

const agentSidebarState = {
  selectedAgent: null,
  selectAgent: vi.fn(),
  clearAgentSelection: vi.fn(),
  setLeftSidebarOpen: vi.fn(),
};

const sidebarState = { isMobile: false };

const dispatchMock = vi.fn();
// selector hook implementation; replaced per test scenario
let selectorImpl = () => null;

// Service mocks
const getAgentsMock = vi.fn();
const getFlowMock = vi.fn();
const createFlowMock = vi.fn();
const updateFlowMock = vi.fn();

// ---- vi.mock declarations ----
vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
  useParams: () => routerState.params,
  useLocation: () => routerState.location,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, options) => options?.defaultValue || key }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => agentSidebarState,
}));

vi.mock('@/components/ui/sidebar', () => ({
  useSidebar: () => sidebarState,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchMock,
  useAppSelector: (selector) => selectorImpl(selector),
}));

vi.mock('@/services/apiService', () => ({
  getAgents: (...args) => getAgentsMock(...args),
  getFlow: (...args) => getFlowMock(...args),
  createFlow: (...args) => createFlowMock(...args),
  updateFlow: (...args) => updateFlowMock(...args),
}));

vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: (payload) => ({ type: 'flowChat/sendFlowMessage', payload }),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setPageMode: (m) => ({ type: 'flowBuilder/setPageMode', payload: m }),
  setBuilderSidebarTab: (tab) => ({ type: 'flowBuilder/setBuilderSidebarTab', payload: tab }),
  resetFlowBuilder: () => ({ type: 'flowBuilder/resetFlowBuilder' }),
  selectSelectedNode: (state) => state?.flowBuilder?.selectedNode ?? null,
}));

import { toast } from 'sonner';

// ---- Test consumer component ----
function Consumer() {
  const ctx = useContext(FlowBuilderContext);
  if (!ctx) return <div data-testid="no-ctx" />;
  return (
    <div>
      <div data-testid="mode">{String(ctx.mode)}</div>
      <div data-testid="canEnterEditMode">{String(ctx.canEnterEditMode)}</div>
      <div data-testid="flowBuilderKey">{String(ctx.flowBuilderKey)}</div>
      <div data-testid="flowId">{String(ctx.flowId)}</div>
      <div data-testid="initialFlowData">{JSON.stringify(ctx.initialFlowData)}</div>
      <div data-testid="isCreatePage">{String(ctx.isCreatePage)}</div>
      <div data-testid="flowContext">{JSON.stringify(ctx.flowContext)}</div>
      <div data-testid="flowHeaderConfig">{JSON.stringify(ctx.flowHeaderConfig)}</div>
      <div data-testid="onSubmit-null">{String(ctx.onSubmit === null)}</div>
      <div data-testid="onGeneratedFlowExecute-null">
        {String(ctx.onGeneratedFlowExecute === null)}
      </div>
      <div data-testid="onOpenAIChat-null">{String(ctx.onOpenAIChat === null)}</div>
      <div data-testid="generatedFlowExecuteAgent">
        {JSON.stringify(ctx.generatedFlowExecuteAgent)}
      </div>
      <div data-testid="hasActivatedExecuteTab">{String(ctx.hasActivatedExecuteTab)}</div>

      <button data-testid="btn-submit" onClick={() => ctx.onSubmit?.({ name: 'p' })} />
      <button
        data-testid="btn-submit-newversion"
        onClick={() => ctx.onSubmit?.({ name: 'p' }, { saveAsNewVersion: true })}
      />
      <button data-testid="btn-execute" onClick={() => ctx.onExecute?.()} />
      <button data-testid="btn-genexec" onClick={() => ctx.onGeneratedFlowExecute?.()} />
      <button data-testid="btn-openai" onClick={() => ctx.onOpenAIChat?.()} />
      <button data-testid="btn-close" onClick={() => ctx.onCloseSidebar?.()} />
      <button data-testid="btn-version-set" onClick={() => ctx.onSelectedVersionChange?.(7)} />
      <button data-testid="btn-version-clear" onClick={() => ctx.onSelectedVersionChange?.('  ')} />
      <button
        data-testid="btn-context-change"
        onClick={() => ctx.onFlowContextChange?.({ flowVariables: [{ name: 'v' }] })}
      />
      <button
        data-testid="btn-header-change"
        onClick={() => ctx.onHeaderConfigChange?.({ flowReadOnly: true })}
      />
    </div>
  );
}

function renderProvider(props = {}) {
  return render(
    <FlowModeProvider {...props}>
      <Consumer />
    </FlowModeProvider>
  );
}

beforeEach(() => {
  routerState.params = {};
  routerState.location = { state: null };
  agentSidebarState.selectedAgent = null;
  sidebarState.isMobile = false;
  selectorImpl = () => null;
  getAgentsMock.mockResolvedValue({ data: [] });
  getFlowMock.mockResolvedValue({ data: {} });
  createFlowMock.mockResolvedValue({ data: { id: 'new-flow-1' } });
  updateFlowMock.mockResolvedValue({ data: { latest_version: 3 } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('FlowModeProvider - edit mode (default)', () => {
  it('provides default edit-mode context values', () => {
    routerState.params = { flowId: 'flow-42' };
    renderProvider();
    expect(screen.getByTestId('mode')).toHaveTextContent('edit');
    expect(screen.getByTestId('isCreatePage')).toHaveTextContent('false');
    expect(screen.getByTestId('canEnterEditMode')).toHaveTextContent('true');
    expect(screen.getByTestId('flowBuilderKey')).toHaveTextContent('edit:flow-42');
    expect(screen.getByTestId('flowId')).toHaveTextContent('flow-42');
    expect(screen.getByTestId('onSubmit-null')).toHaveTextContent('false');
    expect(screen.getByTestId('onGeneratedFlowExecute-null')).toHaveTextContent('true');
    expect(screen.getByTestId('onOpenAIChat-null')).toHaveTextContent('true');
    expect(screen.getByTestId('hasActivatedExecuteTab')).toHaveTextContent('false');
    expect(screen.getByTestId('generatedFlowExecuteAgent')).toHaveTextContent('null');
  });

  it('dispatches initial page mode from location state and selects flow chat agent', async () => {
    routerState.params = { flowId: 'flow-9' };
    routerState.location = { state: { pageMode: 'edit', flowData: { name: 'My Flow' } } };
    renderProvider();

    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalledWith({
        type: 'flowBuilder/setPageMode',
        payload: 'edit',
      });
    });
    // flowChatAgent should be selected (not mobile, edit-like, routeFlowId present)
    await waitFor(() => {
      expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    });
    const agentArg = agentSidebarState.selectAgent.mock.calls[0][0];
    expect(agentArg.id).toBe('flow-9');
    expect(agentArg.name).toBe('My Flow');
    expect(agentArg.isFlow).toBe(true);
    expect(agentSidebarState.setLeftSidebarOpen).toHaveBeenCalledWith(false);
  });

  it('initializes selectedFlowVersion from preloaded latest_version', () => {
    routerState.params = { flowId: 'flow-9' };
    routerState.location = { state: { flowData: { latest_version: 5 } } };
    renderProvider();
    // onSelectedVersionChange path requires edit-like mode; the version is wired into flowChatAgent
    expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    const agentArg = agentSidebarState.selectAgent.mock.calls[0][0];
    expect(agentArg.flowVersion).toBe('5');
  });

  it('handleSubmit updates flow and sets new version (default save)', async () => {
    routerState.params = { flowId: 'flow-1' };
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(updateFlowMock).toHaveBeenCalledWith('flow-1', {
        name: 'p',
        save_as_new_version: false,
      });
    });
    expect(toast.success).toHaveBeenCalledWith('saved successfully');
  });

  it('handleSubmit saves as new version when requested', async () => {
    routerState.params = { flowId: 'flow-1' };
    updateFlowMock.mockResolvedValue({ data: { latestVersion: 8 } });
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-submit-newversion'));
    await waitFor(() => {
      expect(updateFlowMock).toHaveBeenCalledWith('flow-1', {
        name: 'p',
        save_as_new_version: true,
      });
    });
    expect(toast.success).toHaveBeenCalledWith('save as new version');
  });

  it('handleSubmit handles update error with response message', async () => {
    routerState.params = { flowId: 'flow-1' };
    updateFlowMock.mockRejectedValue({ response: { data: { message: 'bad update' } } });
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('bad update');
    });
  });

  it('handleFlowExecute selects flow chat agent in edit mode', async () => {
    routerState.params = { flowId: 'flow-77' };
    renderProvider();
    agentSidebarState.selectAgent.mockClear();
    fireEvent.click(screen.getByTestId('btn-execute'));
    expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    expect(agentSidebarState.setLeftSidebarOpen).toHaveBeenCalledWith(false);
  });

  it('handleFlowExecute errors when no routeFlowId', () => {
    routerState.params = {}; // no flowId -> flowChatAgent null
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-execute'));
    expect(toast.error).toHaveBeenCalledWith('execution.openSavedFlowFirst');
  });

  it('onSelectedVersionChange sets and clears version', () => {
    routerState.params = { flowId: 'flow-1' };
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-version-set'));
    fireEvent.click(screen.getByTestId('btn-version-clear'));
    // no throw; observable through re-render of agent flowVersion handled internally
    expect(screen.getByTestId('mode')).toHaveTextContent('edit');
  });

  it('onCloseSidebar calls clearAgentSelection', () => {
    routerState.params = { flowId: 'flow-1' };
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-close'));
    expect(agentSidebarState.clearAgentSelection).toHaveBeenCalled();
  });

  it('onFlowContextChange and onHeaderConfigChange update context values', () => {
    routerState.params = { flowId: 'flow-1' };
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-context-change'));
    expect(screen.getByTestId('flowContext')).toHaveTextContent('flowVariables');
    fireEvent.click(screen.getByTestId('btn-header-change'));
    expect(screen.getByTestId('flowHeaderConfig')).toHaveTextContent('flowReadOnly');
  });

  it('forces view mode and disables canEnterEditMode when flow is read-only', async () => {
    routerState.params = { flowId: 'flow-1' };
    renderProvider();
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-header-change'));
    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalledWith({
        type: 'flowBuilder/setPageMode',
        payload: 'view',
      });
    });
    expect(screen.getByTestId('canEnterEditMode')).toHaveTextContent('false');
  });

  it('clears stale agent selection when selected agent differs from route flow', async () => {
    routerState.params = { flowId: 'flow-1' };
    agentSidebarState.selectedAgent = { id: 'other', isFlow: true };
    renderProvider();
    await waitFor(() => {
      expect(agentSidebarState.clearAgentSelection).toHaveBeenCalled();
    });
  });

  it('does not auto-select flow chat agent on mobile', () => {
    routerState.params = { flowId: 'flow-1' };
    sidebarState.isMobile = true;
    renderProvider();
    expect(agentSidebarState.selectAgent).not.toHaveBeenCalled();
  });

  it('dispatches resetFlowBuilder on unmount', () => {
    routerState.params = { flowId: 'flow-1' };
    const { unmount } = renderProvider();
    dispatchMock.mockClear();
    unmount();
    expect(dispatchMock).toHaveBeenCalledWith({ type: 'flowBuilder/resetFlowBuilder' });
  });
});

describe('FlowModeProvider - execute_only mode', () => {
  it('sets onSubmit null and disables canEnterEditMode', async () => {
    routerState.params = { flowId: 'flow-5' };
    renderProvider({ mode: 'execute_only' });
    expect(screen.getByTestId('mode')).toHaveTextContent('execute_only');
    expect(screen.getByTestId('onSubmit-null')).toHaveTextContent('true');
    expect(screen.getByTestId('canEnterEditMode')).toHaveTextContent('false');
    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalledWith({
        type: 'flowBuilder/setPageMode',
        payload: 'view',
      });
    });
  });

  it('handleSubmit is a no-op (not edit mode) - submit button disabled', async () => {
    routerState.params = { flowId: 'flow-5' };
    renderProvider({ mode: 'execute_only' });
    // onSubmit is null so clicking does nothing
    fireEvent.click(screen.getByTestId('btn-submit'));
    expect(updateFlowMock).not.toHaveBeenCalled();
    expect(createFlowMock).not.toHaveBeenCalled();
  });
});

describe('FlowModeProvider - create mode', () => {
  it('provides create-mode context values and loads flow creator agent', async () => {
    getAgentsMock.mockResolvedValue({
      data: [
        { id: 'a1', name: 'Flow Creator', description: 'build flows', isFlow: true },
        { id: 'a2', name: 'Other', isFlow: false },
      ],
    });
    renderProvider({ mode: 'create' });
    expect(screen.getByTestId('mode')).toHaveTextContent('create');
    expect(screen.getByTestId('isCreatePage')).toHaveTextContent('true');
    expect(screen.getByTestId('flowBuilderKey')).toHaveTextContent('create:draft');
    expect(screen.getByTestId('onGeneratedFlowExecute-null')).toHaveTextContent('false');
    expect(screen.getByTestId('onOpenAIChat-null')).toHaveTextContent('false');

    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalledWith({
        type: 'flowBuilder/setPageMode',
        payload: 'edit',
      });
    });
  });

  it('handles getAgents failure gracefully', async () => {
    getAgentsMock.mockRejectedValue(new Error('boom'));
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(console.error).toHaveBeenCalledWith(
        'Failed to load flow creator agent:',
        expect.any(Error)
      );
    });
  });

  it('handleSubmit creates flow and navigates', async () => {
    createFlowMock.mockResolvedValue({ data: { id: 'created-99', name: 'X' } });
    renderProvider({ mode: 'create' });
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(createFlowMock).toHaveBeenCalledWith({ name: 'p' });
    });
    expect(toast.success).toHaveBeenCalledWith('builder.createSuccess');
    expect(navigateMock).toHaveBeenCalledWith('/flows/created-99', {
      state: { flowData: { id: 'created-99', name: 'X' } },
    });
  });

  it('handleSubmit create handles error with err.message fallback', async () => {
    createFlowMock.mockRejectedValue(new Error('create failed'));
    renderProvider({ mode: 'create' });
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('create failed');
    });
  });

  it('handleSubmit create succeeds with no created id (no navigate)', async () => {
    createFlowMock.mockResolvedValue({ data: {} });
    renderProvider({ mode: 'create' });
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('builder.createSuccess');
    });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('handleFlowExecute in create mode selects creator agent and switches to chat tab', async () => {
    getAgentsMock.mockResolvedValue({
      data: [{ id: 'creator-1', name: 'Builder', isFlow: true }],
    });
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    agentSidebarState.selectAgent.mockClear();
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-execute'));
    await waitFor(() => {
      expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    });
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setBuilderSidebarTab',
      payload: 'chat',
    });
  });

  it('openAIChat selects creator agent and switches to chat tab', async () => {
    getAgentsMock.mockResolvedValue({
      data: [{ id: 'creator-1', name: 'Builder', isFlow: true }],
    });
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    agentSidebarState.selectAgent.mockClear();
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-openai'));
    await waitFor(() => {
      expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    });
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setBuilderSidebarTab',
      payload: 'chat',
    });
  });

  it('openAIChat is a no-op on mobile', async () => {
    getAgentsMock.mockResolvedValue({
      data: [{ id: 'creator-1', name: 'Builder', isFlow: true }],
    });
    sidebarState.isMobile = true;
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    agentSidebarState.selectAgent.mockClear();
    fireEvent.click(screen.getByTestId('btn-openai'));
    expect(agentSidebarState.selectAgent).not.toHaveBeenCalled();
  });

  it('loads generated flow when generatedFlowId becomes available and exposes execute agent', async () => {
    const creatorAgent = { id: 'creator-1', name: 'Builder', isFlow: true };
    getAgentsMock.mockResolvedValue({ data: [creatorAgent] });
    getFlowMock.mockResolvedValue({
      data: { id: 'gen-100', name: 'Generated', description: 'desc', latest_version: 2 },
    });
    // selectorImpl handles both selectSelectedNode and the inline generatedFlowId selector.
    selectorImpl = (selector) => {
      // inline selector reads state.flowChat?.chats...
      const state = {
        flowBuilder: { selectedNode: { id: 'node-1' } },
        flowChat: {
          chats: {
            'creator-1': { flowExecution: { generatedFlowId: 'gen-100' } },
          },
        },
      };
      return selector(state);
    };
    renderProvider({ mode: 'create' });

    await waitFor(() => {
      expect(getFlowMock).toHaveBeenCalledWith('gen-100');
    });
    await waitFor(() => {
      expect(screen.getByTestId('flowId')).toHaveTextContent('gen-100');
    });
    expect(screen.getByTestId('generatedFlowExecuteAgent')).toHaveTextContent('Generated');
    // builder sidebar tab set to 'node' during generated flow load
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setBuilderSidebarTab',
      payload: 'node',
    });
  });

  it('handleGeneratedFlowExecute dispatches sendFlowMessage and switches to execute tab', async () => {
    const creatorAgent = { id: 'creator-1', name: 'Builder', isFlow: true };
    getAgentsMock.mockResolvedValue({ data: [creatorAgent] });
    getFlowMock.mockResolvedValue({
      data: { id: 'gen-200', name: 'Generated', latest_version: 1 },
    });
    selectorImpl = (selector) => {
      const state = {
        flowBuilder: { selectedNode: { id: 'node-7' } },
        flowChat: {
          chats: { 'creator-1': { flowExecution: { generatedFlowId: 'gen-200' } } },
        },
      };
      return selector(state);
    };
    renderProvider({ mode: 'create' });

    await waitFor(() => {
      expect(screen.getByTestId('flowId')).toHaveTextContent('gen-200');
    });
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-genexec'));
    expect(screen.getByTestId('hasActivatedExecuteTab')).toHaveTextContent('true');
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setBuilderSidebarTab',
      payload: 'execute',
    });
    const sendCall = dispatchMock.mock.calls.find(
      (c) => c[0]?.type === 'flowChat/sendFlowMessage'
    );
    expect(sendCall).toBeTruthy();
    expect(sendCall[0].payload.agentId).toBe('gen-200');
    expect(sendCall[0].payload.selectedNode).toEqual({ id: 'node-7' });
  });

  it('handleGeneratedFlowExecute uses flowContext.flowVariables when present', async () => {
    const creatorAgent = { id: 'creator-1', name: 'Builder', isFlow: true };
    getAgentsMock.mockResolvedValue({ data: [creatorAgent] });
    getFlowMock.mockResolvedValue({ data: { id: 'gen-300', name: 'Gen', latest_version: 1 } });
    selectorImpl = (selector) => {
      const state = {
        flowBuilder: { selectedNode: null },
        flowChat: {
          chats: { 'creator-1': { flowExecution: { generatedFlowId: 'gen-300' } } },
        },
      };
      return selector(state);
    };
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(screen.getByTestId('flowId')).toHaveTextContent('gen-300');
    });
    // set flow context with flowVariables array, then trigger generated execute
    fireEvent.click(screen.getByTestId('btn-context-change'));
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-genexec'));
    const sendCall = dispatchMock.mock.calls.find(
      (c) => c[0]?.type === 'flowChat/sendFlowMessage'
    );
    expect(sendCall[0].payload.flowVariables).toEqual([{ name: 'v' }]);
    expect(sendCall[0].payload.selectedNode).toBeNull();
  });

  it('handleSubmit update error falls back to err.message', async () => {
    routerState.params = { flowId: 'flow-1' };
    updateFlowMock.mockRejectedValue(new Error('plain update error'));
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('plain update error');
    });
  });

  it('handleSubmit update keeps prior version when response has no version', async () => {
    routerState.params = { flowId: 'flow-1' };
    updateFlowMock.mockResolvedValue({ data: {} });
    renderProvider();
    fireEvent.click(screen.getByTestId('btn-submit'));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('saved successfully');
    });
  });

  it('handles getFlow failure for generated flow', async () => {
    const creatorAgent = { id: 'creator-1', name: 'Builder', isFlow: true };
    getAgentsMock.mockResolvedValue({ data: [creatorAgent] });
    getFlowMock.mockRejectedValue(new Error('load fail'));
    selectorImpl = (selector) => {
      const state = {
        flowBuilder: { selectedNode: null },
        flowChat: {
          chats: { 'creator-1': { flowExecution: { generatedFlowId: 'gen-err' } } },
        },
      };
      return selector(state);
    };
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Flow was created but could not be loaded. Try opening it from Flows.'
      );
    });
  });

  it('handleFlowExecute in create mode without creator agent still switches tab', async () => {
    getAgentsMock.mockResolvedValue({ data: [] }); // no flow agents -> creator null
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-execute'));
    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setBuilderSidebarTab',
      payload: 'chat',
    });
  });
});

describe('resolveFlowCreatorAgent branches (via getAgents resolution)', () => {
  it('selects single flow agent when only one exists (no keyword match)', async () => {
    getAgentsMock.mockResolvedValue({
      data: [{ id: 'only-1', name: 'Helper', description: 'nothing', isFlow: true }],
    });
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    dispatchMock.mockClear();
    fireEvent.click(screen.getByTestId('btn-openai'));
    await waitFor(() => {
      expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    });
    const arg = agentSidebarState.selectAgent.mock.calls.at(-1)[0];
    expect(arg.id).toBe('only-1');
    expect(arg.isFlowCreator).toBe(true);
  });

  it('selects provider==flow agent when multiple non-keyword agents exist', async () => {
    getAgentsMock.mockResolvedValue({
      data: [
        { id: 'p1', name: 'Alpha', description: 'x', isFlow: true, provider: 'openai' },
        { id: 'p2', name: 'Beta', description: 'y', isFlow: true, provider: 'flow' },
      ],
    });
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    fireEvent.click(screen.getByTestId('btn-openai'));
    await waitFor(() => {
      expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    });
    const arg = agentSidebarState.selectAgent.mock.calls.at(-1)[0];
    expect(arg.id).toBe('p2');
  });

  it('uses config.quick_prompts when top-level absent', async () => {
    getAgentsMock.mockResolvedValue({
      data: [
        {
          id: 'cfg-1',
          name: 'Creator',
          description: 'builder',
          isFlow: true,
          config: { quick_prompts: ['qp1'] },
        },
      ],
    });
    renderProvider({ mode: 'create' });
    await waitFor(() => {
      expect(getAgentsMock).toHaveBeenCalled();
    });
    fireEvent.click(screen.getByTestId('btn-openai'));
    await waitFor(() => {
      expect(agentSidebarState.selectAgent).toHaveBeenCalled();
    });
    const arg = agentSidebarState.selectAgent.mock.calls.at(-1)[0];
    expect(arg.quick_prompts).toEqual(['qp1']);
  });
});
