import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

vi.mock('@/lib/activeStreamRegistry', () => ({
  registerStreamController: vi.fn(),
  unregisterStreamController: vi.fn(),
  getStreamController: vi.fn(() => null),
}));

import flowChatReducer, {
  resumeFlowExecution,
  watchExecutionConversationStream,
  recordFlowGenerationEvent,
  setFlowExecutionSnapshot,
  addFlowNodeResult,
  appendNodePanel,
  addUserMessage,
  addAgentMessage,
  addErrorMessage,
  setCurrentQuery,
  setUploadingFiles,
  updateFilesUploadProgress,
  clearUploadedFiles,
  removeUploadedFile,
  setFileUploadError,
  setAgentConversationHistory,
  stopMessage,
  setVoiceSummary,
  setAgentConversationId,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  addExecutionConversationMessage,
} from '../flowChatSlice';
import { uploadAgentFiles } from '../../thunks/fileThunk';

const makeStore = (token = 'tok') =>
  configureStore({
    reducer: { flowChat: flowChatReducer, auth: () => ({ token }) },
  });

// Build a fetch whose body.getReader() yields the given SSE text in one chunk
// then signals done.
const sseFetch = (lines, { ok = true, statusText = 'OK' } = {}) => {
  const encoded = new TextEncoder().encode(lines.join('\n'));
  const read = vi
    .fn()
    .mockResolvedValueOnce({ done: false, value: encoded })
    .mockResolvedValueOnce({ done: true });
  return vi.fn().mockResolvedValue({
    ok,
    statusText,
    body: { getReader: () => ({ read, cancel: vi.fn() }) },
  });
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('flowChatSlice — additional reducer branches', () => {
  it('records generation events, snapshots, node results and panels', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    state = flowChatReducer(
      state,
      recordFlowGenerationEvent({ agentId: 'g1', event: { step: 'plan' } })
    );
    expect(state.chats.g1.flowExecution.flowGenerationEvents).toEqual([{ step: 'plan' }]);

    // invalid payloads are ignored
    state = flowChatReducer(state, recordFlowGenerationEvent({ agentId: 'g1' }));
    state = flowChatReducer(state, recordFlowGenerationEvent({ event: { x: 1 } }));
    expect(state.chats.g1.flowExecution.flowGenerationEvents).toHaveLength(1);

    state = flowChatReducer(
      state,
      setFlowExecutionSnapshot({
        agentId: 'g1',
        executionId: 'exec-1',
        flowStatus: 'running',
        currentNode: 'n1',
        progress: { percentage: 10 },
        nodeStatuses: { n1: 'Executing' },
        events: [{ eventType: 'node_started', id: 'e1' }],
        awaitingApproval: {
          executionId: 'exec-1',
          nodeId: 'n1',
          inputRequest: { prompt: 'go?', options: ['yes'] },
          capturedAt: 42,
        },
      })
    );
    expect(state.chats.g1.flowExecution.executionId).toBe('exec-1');
    expect(state.chats.g1.flowExecution.awaitingApproval.inputRequest.prompt).toBe('go?');
    expect(state.chats.g1.flowExecution.awaitingApproval.capturedAt).toBe(42);

    // snapshot without agentId is ignored
    const before = state.chats.g1;
    state = flowChatReducer(state, setFlowExecutionSnapshot({ executionId: 'x' }));
    expect(state.chats.g1).toBe(before);
  });

  it('adds and merges flow node results and live panels', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    // first a live panel creates a stub flow-node-result card
    state = flowChatReducer(
      state,
      appendNodePanel({
        agentId: 'p1',
        nodeId: 'n1',
        nodeName: 'Node 1',
        panel: { type: 'chart', id: 'pan-1' },
        executionId: 'exec-1',
      })
    );
    let card = state.chats.p1.messages.find((m) => m.model === 'flow-node-result');
    expect(card.metadata.nodeOutput.panels).toHaveLength(1);

    // a second panel mutates the same card
    state = flowChatReducer(
      state,
      appendNodePanel({
        agentId: 'p1',
        nodeId: 'n1',
        panel: { type: 'table', id: 'pan-2' },
        executionId: 'exec-1',
      })
    );
    card = state.chats.p1.messages.find((m) => m.model === 'flow-node-result');
    expect(card.metadata.nodeOutput.panels).toHaveLength(2);

    // addFlowNodeResult merges over the existing card (keeps live panels)
    state = flowChatReducer(
      state,
      addFlowNodeResult({
        agentId: 'p1',
        nodeId: 'n1',
        nodeName: 'Node 1',
        nodeType: 'agent',
        nodeOutput: { result: 'done' },
        executionId: 'exec-1',
      })
    );
    card = state.chats.p1.messages.find((m) => m.model === 'flow-node-result');
    expect(card.metadata.eventType).toBe('node_completed');
    expect(card.metadata.nodeOutput.panels).toHaveLength(2);

    // a brand-new node result pushes a fresh card
    state = flowChatReducer(
      state,
      addFlowNodeResult({
        agentId: 'p1',
        nodeId: 'n2',
        nodeName: 'Node 2',
        nodeOutput: '{"k":1}',
      })
    );
    expect(state.chats.p1.messages.filter((m) => m.model === 'flow-node-result')).toHaveLength(2);

    // appendNodePanel with invalid args is a no-op
    const len = state.chats.p1.messages.length;
    state = flowChatReducer(state, appendNodePanel({ agentId: 'p1' }));
    expect(state.chats.p1.messages).toHaveLength(len);
  });

  it('covers shared reducers (query/files/voice/history/stop)', () => {
    let state = flowChatReducer(undefined, addUserMessage({ agentId: 's1', message: 'hi' }));
    expect(state.chats.s1.messages.at(-1).sender).toBe('user');

    state = flowChatReducer(
      state,
      addAgentMessage({ agentId: 's1', response: { content: 'reply', conversation_id: 'c1' } })
    );
    expect(state.chats.s1.conversationId).toBe('c1');
    expect(state.chats.s1.status).toBe('succeeded');

    state = flowChatReducer(state, addErrorMessage({ agentId: 's1', error: 'oops' }));
    expect(state.chats.s1.status).toBe('failed');
    expect(state.chats.s1.error).toBe('oops');

    state = flowChatReducer(state, setCurrentQuery({ agentId: 's1', query: 'typing' }));
    expect(state.chats.s1.currentQuery).toBe('typing');

    state = flowChatReducer(
      state,
      setUploadingFiles({ agentId: 's1', files: [{ id: 'f1' }, { id: 'f2' }] })
    );
    state = flowChatReducer(
      state,
      updateFilesUploadProgress({ agentId: 's1', fileIds: ['f1'], progress: 50 })
    );
    expect(state.chats.s1.uploadedFiles.find((f) => f.id === 'f1').progress).toBe(50);

    state = flowChatReducer(state, removeUploadedFile({ agentId: 's1', fileId: 'f2' }));
    expect(state.chats.s1.uploadedFiles.some((f) => f.id === 'f2')).toBe(false);

    state = flowChatReducer(state, setFileUploadError({ agentId: 's1', error: 'bad upload' }));
    expect(state.chats.s1.fileUploadError).toBe('bad upload');

    state = flowChatReducer(state, clearUploadedFiles({ agentId: 's1' }));
    expect(state.chats.s1.uploadedFiles).toEqual([]);
    expect(state.chats.s1.fileUploadError).toBeNull();

    state = flowChatReducer(
      state,
      setAgentConversationHistory({ agentId: 's1', messages: [{ id: 'm1' }], conversationId: 'c2' })
    );
    expect(state.chats.s1.messages).toEqual([{ id: 'm1' }]);
    expect(state.chats.s1.conversationId).toBe('c2');

    // history without agentId is ignored
    const snapshot = state.chats.s1;
    state = flowChatReducer(state, setAgentConversationHistory({ messages: [] }));
    expect(state.chats.s1).toBe(snapshot);

    state = flowChatReducer(state, setVoiceSummary({ agentId: 's1', summary: 'all good' }));
    expect(state.chats.s1.voiceSummary).toBe('all good');

    state = flowChatReducer(state, stopMessage({ agentId: 's1' }));
    expect(state.chats.s1.status).toBe('idle');
    expect(state.chats.s1.voiceSummary).toBeNull();

    state = flowChatReducer(state, setAgentConversationId({ agentId: 's1', conversationId: 'c3' }));
    expect(state.chats.s1.conversationId).toBe('c3');
  });

  it('sets then clears approval-action pending only for the matching execution/node', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });
    // seed a pending approval via the real action (requires a valid approval action type)
    state = flowChatReducer(
      state,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
        source: 'inline',
      })
    );
    expect(state.chats.a1.flowExecution.approvalActionPending).not.toBeNull();

    // invalid action type → ignored
    const ignored = flowChatReducer(
      state,
      setFlowApprovalActionPending({
        agentId: 'a1',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'x',
      })
    );
    expect(ignored).toBe(state);

    // mismatched execution id → no clear
    let next = flowChatReducer(
      state,
      clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'other' })
    );
    expect(next.chats.a1.flowExecution.approvalActionPending).not.toBeNull();

    // mismatched node id → no clear
    next = flowChatReducer(
      state,
      clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'e1', nodeId: 'zzz' })
    );
    expect(next.chats.a1.flowExecution.approvalActionPending).not.toBeNull();

    // matching → cleared
    next = flowChatReducer(
      state,
      clearFlowApprovalActionPending({ agentId: 'a1', executionId: 'e1', nodeId: 'n1' })
    );
    expect(next.chats.a1.flowExecution.approvalActionPending).toBeNull();

    // no agentId → ignored
    const same = flowChatReducer(state, clearFlowApprovalActionPending({}));
    expect(same).toBe(state);
  });

  it('handles sendFlowMessage.fulfilled awaiting-approval / generation-done / failed branches', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });

    // start a request so activeRequestId matches
    state = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/pending',
      meta: { requestId: 'req-a', arg: { agentId: 'ff1', message: 'go', agent: {} } },
    });

    // awaitingApproval branch
    const approvalState = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/fulfilled',
      meta: { requestId: 'req-a', arg: { agentId: 'ff1' } },
      payload: {
        agentId: 'ff1',
        response: { awaitingApproval: { executionId: 'e1', nodeId: 'n1' } },
        conversationId: 'c1',
      },
    });
    expect(approvalState.chats.ff1.flowExecution.awaitingApproval).toEqual({
      executionId: 'e1',
      nodeId: 'n1',
    });
    expect(approvalState.chats.ff1.status).toBe('idle');

    // flow-generation-done branch
    const genState = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/fulfilled',
      meta: { requestId: 'req-a', arg: { agentId: 'ff1' } },
      payload: {
        agentId: 'ff1',
        response: { model: 'flow-generation-done', flowId: 'flow-9', flowName: 'My Flow' },
      },
    });
    expect(genState.chats.ff1.flowExecution.createdFlowId).toBe('flow-9');
    expect(genState.chats.ff1.flowExecution.createdFlowName).toBe('My Flow');
    expect(genState.chats.ff1.status).toBe('succeeded');

    // failed flow status branch
    const failedState = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/fulfilled',
      meta: { requestId: 'req-a', arg: { agentId: 'ff1' } },
      payload: {
        agentId: 'ff1',
        response: { content: 'done', metadata: { flowStatus: 'failed' } },
      },
    });
    expect(failedState.chats.ff1.status).toBe('failed');
    expect(failedState.chats.ff1.flowExecution.flowStatus).toBe('failed');

    // stale requestId is ignored
    const ignored = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/fulfilled',
      meta: { requestId: 'stale-req', arg: { agentId: 'ff1' } },
      payload: { agentId: 'ff1', response: {} },
    });
    expect(ignored.chats.ff1.activeRequestId).toBe('req-a');
  });

  it('handles sendFlowMessage.rejected non-aborted error and create-flow-generation error', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });
    state = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/pending',
      meta: { requestId: 'req-r', arg: { agentId: 'fr1', message: 'go', agent: {} } },
    });

    const rejected = flowChatReducer(state, {
      type: 'flowChat/sendFlowMessage/rejected',
      meta: { requestId: 'req-r', arg: { agentId: 'fr1', message: 'go', agent: {} } },
      payload: { error: 'boom' },
      error: { message: 'boom' },
    });
    expect(rejected.chats.fr1.status).toBe('failed');
    expect(rejected.chats.fr1.error).toBe('boom');
    expect(rejected.chats.fr1.messages.at(-1).error).toBe(true);

    // create-flow generation error suppresses the agent error message
    let createState = flowChatReducer(undefined, { type: '@@INIT' });
    createState = flowChatReducer(createState, {
      type: 'flowChat/sendFlowMessage/pending',
      meta: {
        requestId: 'req-c',
        arg: { agentId: 'fr2', message: 'build', agent: { flowChatMode: 'create' } },
      },
    });
    const beforeCount = createState.chats.fr2.messages.length;
    const createRejected = flowChatReducer(createState, {
      type: 'flowChat/sendFlowMessage/rejected',
      meta: {
        requestId: 'req-c',
        arg: { agentId: 'fr2', message: 'build', agent: { flowChatMode: 'create' } },
      },
      payload: { error: 'gen failed', isFlowGenerationError: true },
      error: { message: 'gen failed' },
    });
    expect(createRejected.chats.fr2.status).toBe('failed');
    // no extra agent error message appended
    expect(createRejected.chats.fr2.messages.length).toBe(beforeCount);
  });

  it('handles uploadAgentFiles.rejected for flow agents and ignores non-flow agents', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });
    const files = [new File(['a'], 'a.txt', { type: 'text/plain' })];

    state = flowChatReducer(
      state,
      uploadAgentFiles.pending('u1', { agentId: 'fu1', files, agent: { isFlow: true } })
    );

    // non-flow agent rejection is ignored
    const ignored = flowChatReducer(
      state,
      uploadAgentFiles.rejected(
        null,
        'u1',
        { agentId: 'fu1', files, agent: { isFlow: false } },
        { agentId: 'fu1', error: 'nope' }
      )
    );
    expect(ignored.chats.fu1.uploadedFiles[0].status).toBe('uploading');

    // flow agent rejection marks files errored
    const rejected = flowChatReducer(
      state,
      uploadAgentFiles.rejected(
        null,
        'u1',
        { agentId: 'fu1', files, agent: { isFlow: true } },
        { agentId: 'fu1', error: 'upload broke' }
      )
    );
    expect(rejected.chats.fu1.fileUploadError).toBe('upload broke');
    expect(rejected.chats.fu1.uploadedFiles[0].status).toBe('error');
  });

  it('handles resumeFlowExecution.rejected aborted branch and the agentChat progress matcher', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });
    state = flowChatReducer(
      state,
      setUploadingFiles({ agentId: 'rr1', files: [{ id: 'fa', progress: 0 }] })
    );

    // aborted resume rejection just resets status to idle (no error message pushed)
    const abortedState = flowChatReducer(state, {
      type: 'flowChat/resumeFlowExecution/rejected',
      payload: undefined,
      error: { name: 'AbortError' },
      meta: { arg: { agentId: 'rr1' }, aborted: true },
    });
    expect(abortedState.chats.rr1.status).toBe('idle');
    expect(abortedState.chats.rr1.messages.some((m) => m.error)).toBe(false);

    // non-aborted resume rejection pushes an error message
    const failedState = flowChatReducer(state, {
      type: 'flowChat/resumeFlowExecution/rejected',
      payload: undefined,
      error: { message: 'fail' },
      meta: { arg: { agentId: 'rr1' }, aborted: false },
    });
    expect(failedState.chats.rr1.status).toBe('failed');
    expect(failedState.chats.rr1.messages.at(-1).error).toBe(true);

    // cross-slice progress matcher updates uploadedFiles by id
    const progressed = flowChatReducer(state, {
      type: 'agentChat/updateFilesUploadProgress',
      payload: { agentId: 'rr1', fileIds: ['fa'], progress: 75 },
    });
    expect(progressed.chats.rr1.uploadedFiles[0].progress).toBe(75);

    // matcher is a no-op when the chat does not exist
    const untouched = flowChatReducer(state, {
      type: 'agentChat/updateFilesUploadProgress',
      payload: { agentId: 'missing', fileIds: ['x'], progress: 1 },
    });
    expect(untouched.chats.missing).toBeUndefined();
  });

  it('emits a rich flow-node-result for node_completed execution messages', () => {
    let state = flowChatReducer(undefined, { type: '@@INIT' });
    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'rich1',
        message: {
          id: 'm-rich',
          event_type: 'node_completed',
          node_id: 'n1',
          node_name: 'Render',
          message: 'Completed',
          execution_id: 'exec-1',
          metadata: {
            node_type: 'render',
            node_output: { artifact_path: '/tmp/out.mp4', media_type: 'video' },
          },
        },
      })
    );
    expect(state.chats.rich1.messages.some((m) => m.model === 'flow-node-result')).toBe(true);
  });
});

describe('flowChatSlice — resumeFlowExecution thunk (streaming)', () => {
  it('throws when the resume stream response is not ok', async () => {
    const store = makeStore();
    global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Bad Gateway' });

    const result = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-r',
        executionId: 'exec-1',
        nodeId: 'n1',
        inputValue: 'approve',
      })
    );

    expect(result.type).toBe('flowChat/resumeFlowExecution/rejected');
    expect(result.error.message).toContain('Failed to resume execution');
  });

  it('processes an input_required event stream and captures awaiting approval', async () => {
    const store = makeStore();
    global.fetch = sseFetch([
      'data: {"type":"event","execution_id":"exec-1","event":{"event_type":"input_required","node_id":"approve_node","node_name":"Approve","node_type":"human_approval","input_request":{"prompt":"Approve scaling?","input_type":"choice","options":["approve","reject"]}}}',
      'data: [DONE]',
      '',
    ]);

    const result = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-r2',
        executionId: 'exec-1',
        nodeId: 'approve_node',
        inputValue: 'approve',
      })
    );

    expect(result.type).toBe('flowChat/resumeFlowExecution/fulfilled');
    expect(result.payload.awaitingApproval).toMatchObject({
      executionId: 'exec-1',
      nodeId: 'approve_node',
    });
    // pending push from .pending added a user message
    const msgs = store.getState().flowChat.chats['flow-r2'].messages;
    expect(msgs.some((m) => m.sender === 'agent' && m.data === 'Approve scaling?')).toBe(true);
  });

  it('captures input_required from a resume notification frame', async () => {
    const store = makeStore();
    global.fetch = sseFetch([
      'data: {"type":"notification","execution_id":"exec-n","event":{"event_type":"input_required","priority":"high","node_id":"approve2","node_name":"Approve 2","node_type":"human_approval","input_request":{"prompt":"OK?","input_type":"choice","options":["yes","no"]},"show_in_conversation":true},"message":{"content":"need input"}}',
      'data: [DONE]',
      '',
    ]);

    const result = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-rn',
        executionId: 'exec-n',
        nodeId: 'approve2',
        inputValue: 'yes',
      })
    );

    expect(result.type).toBe('flowChat/resumeFlowExecution/fulfilled');
    expect(result.payload.awaitingApproval).toMatchObject({
      executionId: 'exec-n',
      nodeId: 'approve2',
      nodeType: 'human_approval',
    });
    const msgs = store.getState().flowChat.chats['flow-rn'].messages;
    expect(msgs.some((m) => m.data === 'OK?')).toBe(true);
  });

  it('processes node events and notifications from a resume stream', async () => {
    const store = makeStore();
    global.fetch = sseFetch([
      'data: {"type":"event","execution_id":"exec-2","event":{"event_type":"node_started","node_id":"n1","node_name":"Step","node_type":"agent_call"},"status":{"flow_status":"running"}}',
      'data: {"type":"notification","execution_id":"exec-2","event":{"priority":"high","type":"notification","node_id":"n1","message":"running step"},"message":{"content":"running step"}}',
      'data: {"type":"event","execution_id":"exec-2","event":{"event_type":"flow_completed"},"status":{"flow_status":"completed"}}',
      '{}',
      'data: {}',
      'data: not-json{',
      '',
    ]);

    const result = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-r3',
        executionId: 'exec-2',
        nodeId: 'n1',
        inputValue: 'go',
      })
    );

    expect(result.type).toBe('flowChat/resumeFlowExecution/fulfilled');
    const flowExec = store.getState().flowChat.chats['flow-r3'].flowExecution;
    expect(flowExec.executionId).toBe('exec-2');
    // notification surfaced as an agent message
    const msgs = store.getState().flowChat.chats['flow-r3'].messages;
    expect(msgs.some((m) => m.model === 'flow-notification')).toBe(true);
  });
});

describe('flowChatSlice — watchExecutionConversationStream thunk (streaming)', () => {
  it('rejects when agentId or executionId is missing', async () => {
    const store = makeStore();
    const result = await store.dispatch(
      watchExecutionConversationStream({ agentId: '', executionId: '' })
    );
    expect(result.type).toBe('flowChat/watchExecutionConversationStream/rejected');
    expect(result.payload.error).toContain('requires agentId and executionId');
  });

  it('throws and dispatches failure when the watch response is not ok', async () => {
    const store = makeStore();
    global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Forbidden' });

    const result = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'w1', executionId: 'exec-1' })
    );

    expect(result.type).toBe('flowChat/watchExecutionConversationStream/rejected');
    expect(result.payload.error).toContain('Failed to watch execution');
  });

  it('dispatches message, notification and done events from the stream', async () => {
    const store = makeStore();
    // Seed the flowExecution.executionId so the terminal 'done' event (guarded by a
    // matching executionId) is applied to flowStatus.
    store.dispatch(setFlowExecutionSnapshot({ agentId: 'w2', executionId: 'exec-1' }));
    global.fetch = sseFetch([
      'event: message',
      'data: {"id":"m1","event_type":"message","message":"Hello from flow","execution_id":"exec-1","node_id":"n1","created_at":"2026-06-15T10:00:00Z"}',
      '',
      'event: message',
      'data: {"id":"n-note","event_type":"notification","message":"a note","node_id":"n1","node_name":"Node","execution_id":"exec-1","flow_id":"flow-1"}',
      '',
      'event: message',
      'data: {"id":"agent-in","event_type":"agent_input","message":"raw prompt"}',
      '',
      'event: done',
      'data: {"status":"completed"}',
      '',
    ]);

    const result = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'w2', executionId: 'exec-1' })
    );

    expect(result.type).toBe('flowChat/watchExecutionConversationStream/fulfilled');
    expect(result.payload).toMatchObject({ agentId: 'w2', executionId: 'exec-1', reused: false });

    const chat = store.getState().flowChat.chats.w2;
    expect(chat.messages.some((m) => m.data === 'Hello from flow')).toBe(true);
    expect(chat.messages.some((m) => m.model === 'flow-notification')).toBe(true);
    // agent_input should NOT have created a message
    expect(chat.messages.some((m) => m.data === 'raw prompt')).toBe(false);
    // done event marked the stream complete
    expect(chat.flowExecution.flowStatus).toBe('completed');
  });

  it('tolerates malformed JSON lines without failing the stream', async () => {
    const store = makeStore();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch = sseFetch([
      'event: message',
      'data: {bad json',
      '',
      'event: done',
      'data: {"status":"completed"}',
      '',
    ]);

    const result = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'w3', executionId: 'exec-1' })
    );

    expect(result.type).toBe('flowChat/watchExecutionConversationStream/fulfilled');
    expect(errSpy).toHaveBeenCalled();
  });
});
