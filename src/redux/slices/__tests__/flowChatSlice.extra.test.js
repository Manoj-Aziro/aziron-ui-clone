import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import flowChatReducer, {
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
  recordFlowGenerationEvent,
  addFlowNodeResult,
  appendNodePanel,
  addExecutionConversationMessage,
  clearFlowApprovalActionPending,
  setFlowApprovalActionPending,
  setFlowExecutionSnapshot,
  resumeFlowExecution,
  watchExecutionConversationStream,
} from '../flowChatSlice';
import { fileRegistry } from '../chat/fileRegistry';
import { uploadAgentFiles } from '../../thunks/fileThunk';

const SEND_FLOW_PENDING = 'flowChat/sendFlowMessage/pending';
const SEND_FLOW_FULFILLED = 'flowChat/sendFlowMessage/fulfilled';
const SEND_FLOW_REJECTED = 'flowChat/sendFlowMessage/rejected';

// ── SSE helpers ────────────────────────────────────────────────────────────
function sseReader(chunks) {
  const enc = new TextEncoder();
  const q = chunks.map((c) => enc.encode(c));
  let i = 0;
  return {
    read: () =>
      i < q.length
        ? Promise.resolve({ done: false, value: q[i++] })
        : Promise.resolve({ done: true, value: undefined }),
  };
}

function makeStore() {
  return configureStore({
    reducer: {
      auth: () => ({ token: 'tok' }),
      flowChat: flowChatReducer,
    },
  });
}

const seed = () => flowChatReducer(undefined, { type: '@@INIT' });

describe('flowChatSlice extra coverage', () => {
  beforeEach(() => {
    fileRegistry.clear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Simple shared reducers ───────────────────────────────────────────────
  it('addUserMessage and addAgentMessage append messages and set conversationId', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      addUserMessage({
        agentId: 'a',
        message: 'hi',
        fileAttachments: [{ id: 'f' }],
      })
    );
    expect(state.chats.a.messages[0]).toMatchObject({
      sender: 'user',
      data: 'hi',
      fileAttachments: [{ id: 'f' }],
    });

    state = flowChatReducer(
      state,
      addAgentMessage({
        agentId: 'a',
        response: { id: 'ag', content: 'hello', model: 'm', conversation_id: 'c-99' },
      })
    );
    expect(state.chats.a.messages.at(-1)).toMatchObject({ sender: 'agent', data: 'hello' });
    expect(state.chats.a.status).toBe('succeeded');
    expect(state.chats.a.conversationId).toBe('c-99');
  });

  it('addAgentMessage falls back to generated id and empty content', () => {
    let state = seed();
    state = flowChatReducer(state, addAgentMessage({ agentId: 'a', response: {} }));
    const msg = state.chats.a.messages.at(-1);
    expect(msg.data).toBe('');
    expect(typeof msg.id).toBe('string');
  });

  it('addErrorMessage pushes an error agent message and marks failed', () => {
    let state = seed();
    state = flowChatReducer(state, addErrorMessage({ agentId: 'a', error: 'boom' }));
    expect(state.chats.a.messages.at(-1)).toMatchObject({ error: true, data: 'boom' });
    expect(state.chats.a.status).toBe('failed');
    expect(state.chats.a.error).toBe('boom');

    state = flowChatReducer(state, addErrorMessage({ agentId: 'a', error: undefined }));
    expect(state.chats.a.messages.at(-1).data).toBe('Something went wrong. Please try again.');
  });

  it('setCurrentQuery, stopMessage, setVoiceSummary, setAgentConversationId', () => {
    let state = seed();
    state = flowChatReducer(state, setCurrentQuery({ agentId: 'a', query: 'q1' }));
    expect(state.chats.a.currentQuery).toBe('q1');

    state = flowChatReducer(state, setVoiceSummary({ agentId: 'a', summary: 'sum' }));
    expect(state.chats.a.voiceSummary).toBe('sum');

    state = flowChatReducer(state, stopMessage({ agentId: 'a' }));
    expect(state.chats.a.status).toBe('idle');
    expect(state.chats.a.voiceSummary).toBeNull();

    state = flowChatReducer(state, setAgentConversationId({ agentId: 'a', conversationId: 'cv' }));
    expect(state.chats.a.conversationId).toBe('cv');
  });

  it('setAgentConversationHistory replaces messages or no-ops without agentId', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      setAgentConversationHistory({
        agentId: 'a',
        messages: [{ id: '1', data: 'old' }],
        conversationId: 'h-1',
      })
    );
    expect(state.chats.a.messages).toHaveLength(1);
    expect(state.chats.a.conversationId).toBe('h-1');

    // non-array messages -> []
    state = flowChatReducer(
      state,
      setAgentConversationHistory({ agentId: 'a', messages: null, conversationId: null })
    );
    expect(state.chats.a.messages).toEqual([]);

    // missing agentId -> unchanged
    const before = state;
    state = flowChatReducer(state, setAgentConversationHistory({}));
    expect(state).toBe(before);
  });

  // ── uploaded files reducers ──────────────────────────────────────────────
  it('clearUploadedFiles removes registry refs unless preserveRegistry', () => {
    const fileA = new File(['a'], 'a.txt', { type: 'text/plain' });
    const refA = fileRegistry.register(fileA, 'ref-a');

    let state = seed();
    state = flowChatReducer(
      state,
      setUploadingFiles({ agentId: 'a', files: [{ id: 'f1', fileRefId: refA }] })
    );
    state = flowChatReducer(state, setFileUploadError({ agentId: 'a', error: 'oops' }));
    expect(state.chats.a.fileUploadError).toBe('oops');

    state = flowChatReducer(state, clearUploadedFiles({ agentId: 'a' }));
    expect(state.chats.a.uploadedFiles).toEqual([]);
    expect(state.chats.a.fileUploadError).toBeNull();
    expect(fileRegistry.get('ref-a')).toBeNull();
  });

  it('clearUploadedFiles with preserveRegistry keeps registry entries', () => {
    const fileB = new File(['b'], 'b.txt', { type: 'text/plain' });
    const refB = fileRegistry.register(fileB, 'ref-b');

    let state = seed();
    state = flowChatReducer(
      state,
      setUploadingFiles({ agentId: 'a', files: [{ id: 'f1', fileRefId: refB }] })
    );
    state = flowChatReducer(state, clearUploadedFiles({ agentId: 'a', preserveRegistry: true }));
    expect(state.chats.a.uploadedFiles).toEqual([]);
    expect(fileRegistry.get('ref-b')).toBeTruthy();
  });

  it('removeUploadedFile removes a single file and its registry ref', () => {
    const fileC = new File(['c'], 'c.txt', { type: 'text/plain' });
    const refC = fileRegistry.register(fileC, 'ref-c');

    let state = seed();
    state = flowChatReducer(
      state,
      setUploadingFiles({
        agentId: 'a',
        files: [{ id: 'f1', fileRefId: refC }, { id: 'f2' }],
      })
    );
    state = flowChatReducer(state, removeUploadedFile({ agentId: 'a', fileId: 'f1' }));
    expect(state.chats.a.uploadedFiles).toEqual([{ id: 'f2' }]);
    expect(fileRegistry.get('ref-c')).toBeNull();
  });

  it('updateFilesUploadProgress updates progress for matching ids only', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      setUploadingFiles({
        agentId: 'a',
        files: [
          { id: 'f1', progress: 0 },
          { id: 'f2', progress: 0 },
        ],
      })
    );
    state = flowChatReducer(
      state,
      updateFilesUploadProgress({ agentId: 'a', fileIds: ['f1'], progress: 42 })
    );
    expect(state.chats.a.uploadedFiles.find((f) => f.id === 'f1').progress).toBe(42);
    expect(state.chats.a.uploadedFiles.find((f) => f.id === 'f2').progress).toBe(0);
  });

  it('agentChat/updateFilesUploadProgress matcher mirrors progress only when chat exists', () => {
    let state = seed();
    // chat does not exist -> no-op, no state created
    state = flowChatReducer(state, {
      type: 'agentChat/updateFilesUploadProgress',
      payload: { agentId: 'missing', fileIds: ['x'], progress: 50 },
    });
    expect(state.chats.missing).toBeUndefined();

    state = flowChatReducer(
      state,
      setUploadingFiles({ agentId: 'a', files: [{ id: 'f1', progress: 0 }] })
    );
    state = flowChatReducer(state, {
      type: 'agentChat/updateFilesUploadProgress',
      payload: { agentId: 'a', fileIds: ['f1'], progress: 77 },
    });
    expect(state.chats.a.uploadedFiles[0].progress).toBe(77);
  });

  // ── recordFlowGenerationEvent ────────────────────────────────────────────
  it('recordFlowGenerationEvent appends generation events and guards invalid payloads', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      recordFlowGenerationEvent({ agentId: 'a', event: { kind: 'gen-1' } })
    );
    state = flowChatReducer(
      state,
      recordFlowGenerationEvent({ agentId: 'a', event: { kind: 'gen-2' } })
    );
    expect(state.chats.a.flowExecution.flowGenerationEvents).toHaveLength(2);

    // invalid -> no-op
    const before = state;
    state = flowChatReducer(state, recordFlowGenerationEvent({ agentId: 'a', event: null }));
    expect(state).toBe(before);
    state = flowChatReducer(state, recordFlowGenerationEvent({ agentId: '', event: {} }));
    expect(state).toBe(before);
  });

  // ── addFlowNodeResult ────────────────────────────────────────────────────
  it('addFlowNodeResult creates a node result card then merges into it', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      addFlowNodeResult({
        agentId: 'a',
        nodeId: 'n1',
        nodeName: 'Build',
        nodeType: 'tool',
        nodeOutput: '{"panels":[{"id":"p1"}]}',
        executionId: 'e1',
      })
    );
    const created = state.chats.a.messages.find((m) => m.model === 'flow-node-result');
    expect(created.metadata.nodeOutput.panels).toEqual([{ id: 'p1' }]);
    expect(created.data).toBe('Node **Build** completed');

    // second call with same nodeId+executionId merges in place (keeps live panels)
    state = flowChatReducer(
      state,
      addFlowNodeResult({
        agentId: 'a',
        nodeId: 'n1',
        nodeName: 'Build',
        nodeType: 'tool',
        nodeOutput: { panels: [{ id: 'final' }], extra: 'x' },
        executionId: 'e1',
      })
    );
    const cards = state.chats.a.messages.filter((m) => m.model === 'flow-node-result');
    expect(cards).toHaveLength(1);
    // live panels (p1) take precedence over final panels
    expect(cards[0].metadata.nodeOutput.panels).toEqual([{ id: 'p1' }]);
    expect(cards[0].metadata.nodeOutput.extra).toBe('x');
    expect(cards[0].metadata.eventType).toBe('node_completed');
  });

  it('addFlowNodeResult falls back to nodeId in label when nodeName missing', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      addFlowNodeResult({ agentId: 'a', nodeId: 'only-id', nodeOutput: null })
    );
    const card = state.chats.a.messages.find((m) => m.model === 'flow-node-result');
    expect(card.data).toBe('Node **only-id** completed');
    expect(card.metadata.nodeOutput).toEqual({});
  });

  // ── appendNodePanel ──────────────────────────────────────────────────────
  it('appendNodePanel creates a running card then appends panels in place', () => {
    let state = seed();
    // guard branch: missing panel -> no-op
    const before = seed();
    const guarded = flowChatReducer(before, appendNodePanel({ agentId: 'a', nodeId: 'n1' }));
    expect(guarded).toBe(before);

    state = flowChatReducer(
      state,
      appendNodePanel({
        agentId: 'a',
        nodeId: 'n1',
        nodeName: 'Live',
        nodeType: 'tool',
        panel: { id: 'p1' },
        executionId: 'e1',
      })
    );
    let card = state.chats.a.messages.find((m) => m.model === 'flow-node-result');
    expect(card.metadata.nodeOutput.panels).toEqual([{ id: 'p1' }]);
    expect(card.metadata.nodeOutput.status).toBe('running');

    state = flowChatReducer(
      state,
      appendNodePanel({
        agentId: 'a',
        nodeId: 'n1',
        panel: { id: 'p2' },
        executionId: 'e1',
      })
    );
    card = state.chats.a.messages.find((m) => m.model === 'flow-node-result');
    expect(card.metadata.nodeOutput.panels).toEqual([{ id: 'p1' }, { id: 'p2' }]);
    // still a single card
    expect(state.chats.a.messages.filter((m) => m.model === 'flow-node-result')).toHaveLength(1);
  });

  // ── clearFlowApprovalActionPending ───────────────────────────────────────
  it('clearFlowApprovalActionPending clears matching pending and respects scope guards', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      setFlowApprovalActionPending({
        agentId: 'a',
        executionId: 'e1',
        nodeId: 'n1',
        actionType: 'approve_flow',
      })
    );
    expect(state.chats.a.flowExecution.approvalActionPending).toMatchObject({
      executionId: 'e1',
      nodeId: 'n1',
      actionType: 'approve_flow',
    });

    // mismatched executionId -> keeps pending
    let kept = flowChatReducer(
      state,
      clearFlowApprovalActionPending({ agentId: 'a', executionId: 'OTHER', nodeId: 'n1' })
    );
    expect(kept.chats.a.flowExecution.approvalActionPending).not.toBeNull();

    // mismatched nodeId -> keeps pending
    kept = flowChatReducer(
      state,
      clearFlowApprovalActionPending({ agentId: 'a', executionId: 'e1', nodeId: 'OTHER' })
    );
    expect(kept.chats.a.flowExecution.approvalActionPending).not.toBeNull();

    // matching -> clears
    state = flowChatReducer(
      state,
      clearFlowApprovalActionPending({ agentId: 'a', executionId: 'e1', nodeId: 'n1' })
    );
    expect(state.chats.a.flowExecution.approvalActionPending).toBeNull();

    // no pending now -> early return no-op
    const after = flowChatReducer(state, clearFlowApprovalActionPending({ agentId: 'a' }));
    expect(after.chats.a.flowExecution.approvalActionPending).toBeNull();

    // missing agentId -> no-op
    const noAgent = flowChatReducer(state, clearFlowApprovalActionPending({}));
    expect(noAgent).toBe(state);
  });

  // ── addExecutionConversationMessage rich node output ──────────────────────
  it('addExecutionConversationMessage emits a flow-node-result card for rich node_completed output', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'a',
        message: {
          id: 'mc-1',
          content: 'Completed: Render Video',
          event_type: 'node_completed',
          execution_id: 'e1',
          node_id: 'render',
          node_name: 'Render Video',
          created_at: '2026-06-03T07:33:23Z',
          metadata: {
            node_type: 'tool',
            node_output: { artifact_path: '/tmp/out.mp4', media_type: 'video/mp4' },
          },
        },
      })
    );
    const resultCard = state.chats.a.messages.find((m) => m.model === 'flow-node-result');
    expect(resultCard).toBeTruthy();
    expect(resultCard.metadata.nodeOutput).toMatchObject({ artifact_path: '/tmp/out.mp4' });
    expect(resultCard.metadata.nodeName).toBe('Render Video');
  });

  it('addExecutionConversationMessage unwraps code_block envelope output', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      addExecutionConversationMessage({
        agentId: 'a',
        message: {
          id: 'mc-2',
          content: 'done',
          event_type: 'node_completed',
          execution_id: 'e1',
          node_id: 'analyze',
          created_at: '2026-06-03T07:34:00Z',
          metadata: {
            node_output: { output: { metrics: { score: 1 } } },
          },
        },
      })
    );
    const resultCard = state.chats.a.messages.find((m) => m.model === 'flow-node-result');
    expect(resultCard.metadata.nodeOutput).toMatchObject({ metrics: { score: 1 } });
  });

  it('addExecutionConversationMessage guards invalid payloads', () => {
    const before = seed();
    let state = flowChatReducer(before, addExecutionConversationMessage({ agentId: 'a' }));
    expect(state).toBe(before);
    state = flowChatReducer(before, addExecutionConversationMessage({ message: {} }));
    expect(state).toBe(before);
  });

  // ── sendFlowMessage.pending with fileMetadataIds ─────────────────────────
  it('sendFlowMessage.pending builds attachments from fileMetadataIds', () => {
    let state = seed();
    state = flowChatReducer(
      state,
      setUploadingFiles({
        agentId: 'a',
        files: [
          {
            id: 'u1',
            name: 'doc.pdf',
            size: 10,
            type: 'application/pdf',
            fileMetadataId: 'meta-1',
            fileRefId: 'rf-1',
            preview: null,
          },
        ],
      })
    );
    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-fm',
        arg: { agentId: 'a', message: 'use doc', fileMetadataIds: ['meta-1'], agent: {} },
      },
    });
    const userMsg = state.chats.a.messages.at(-1);
    expect(userMsg.fileAttachments).toEqual([
      expect.objectContaining({ fileMetadataId: 'meta-1', uploadStatus: 'completed' }),
    ]);
  });

  // ── sendFlowMessage.fulfilled branches ───────────────────────────────────
  it('sendFlowMessage.fulfilled handles awaitingApproval response', () => {
    let state = seed();
    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-a',
        arg: { agentId: 'a', message: 'go', agent: {} },
      },
    });
    state = flowChatReducer(state, {
      type: SEND_FLOW_FULFILLED,
      payload: {
        agentId: 'a',
        response: { awaitingApproval: { executionId: 'e1', nodeId: 'n1' } },
        conversationId: null,
      },
      meta: {
        requestId: 'req-a',
        arg: { agentId: 'a' },
      },
    });
    expect(state.chats.a.flowExecution.awaitingApproval).toMatchObject({ nodeId: 'n1' });
    expect(state.chats.a.status).toBe('idle');
  });

  it('sendFlowMessage.fulfilled handles flow-generation-done response', () => {
    let state = seed();
    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-g',
        arg: { agentId: 'a', message: 'create flow', agent: { flowChatMode: 'create' } },
      },
    });
    state = flowChatReducer(state, {
      type: SEND_FLOW_FULFILLED,
      payload: {
        agentId: 'a',
        response: { model: 'flow-generation-done', flowId: 'flow-42', flowName: 'My Flow' },
        conversationId: null,
      },
      meta: {
        requestId: 'req-g',
        arg: { agentId: 'a' },
      },
    });
    expect(state.chats.a.flowExecution.createdFlowId).toBe('flow-42');
    expect(state.chats.a.flowExecution.createdFlowName).toBe('My Flow');
    expect(state.chats.a.status).toBe('succeeded');
  });

  it('sendFlowMessage.fulfilled completes a still-running execution', () => {
    let state = seed();
    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-c',
        arg: { agentId: 'a', message: 'run', agent: {} },
      },
    });
    state = flowChatReducer(
      state,
      setFlowExecutionSnapshot({ agentId: 'a', flowStatus: 'running', currentNode: 'nX' })
    );
    // re-set the activeRequestId because snapshot rebuilt flowExecution only
    state = flowChatReducer(state, {
      type: SEND_FLOW_FULFILLED,
      payload: {
        agentId: 'a',
        response: { id: 'r', content: 'all done', model: 'flow' },
        conversationId: 'conv-x',
      },
      meta: {
        requestId: 'req-c',
        arg: { agentId: 'a' },
      },
    });
    expect(state.chats.a.flowExecution.flowStatus).toBe('completed');
    expect(state.chats.a.flowExecution.currentNode).toBe('');
    expect(state.chats.a.messages.at(-1).data).toBe('all done');
    expect(state.chats.a.conversationId).toBe('conv-x');
  });

  // ── sendFlowMessage.rejected (non-aborted) ───────────────────────────────
  it('sendFlowMessage.rejected (non-aborted) pushes error message', () => {
    let state = seed();
    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-e',
        arg: { agentId: 'a', message: 'oops', agent: {} },
      },
    });
    state = flowChatReducer(state, {
      type: SEND_FLOW_REJECTED,
      payload: { error: 'server exploded' },
      error: {},
      meta: {
        requestId: 'req-e',
        aborted: false,
        arg: { agentId: 'a', message: 'oops', agent: {} },
      },
    });
    expect(state.chats.a.status).toBe('failed');
    expect(state.chats.a.error).toBe('server exploded');
    expect(state.chats.a.messages.at(-1)).toMatchObject({ error: true, data: 'server exploded' });
  });

  it('sendFlowMessage.rejected suppresses agent error message for create flow generation errors', () => {
    let state = seed();
    state = flowChatReducer(state, {
      type: SEND_FLOW_PENDING,
      meta: {
        requestId: 'req-cg',
        arg: { agentId: 'a', message: 'make flow', agent: { flowChatMode: 'create' } },
      },
    });
    const countBefore = state.chats.a.messages.length;
    state = flowChatReducer(state, {
      type: SEND_FLOW_REJECTED,
      payload: { error: 'gen failed', isFlowGenerationError: true },
      error: {},
      meta: {
        requestId: 'req-cg',
        aborted: false,
        arg: { agentId: 'a', message: 'make flow', agent: { flowChatMode: 'create' } },
      },
    });
    expect(state.chats.a.status).toBe('failed');
    // no extra agent error message appended
    expect(state.chats.a.messages.length).toBe(countBefore);
  });

  // ── uploadAgentFiles.rejected ────────────────────────────────────────────
  it('uploadAgentFiles.rejected marks uploading files as error', () => {
    let state = seed();
    const files = [new File(['a'], 'a.txt', { type: 'text/plain' })];
    state = flowChatReducer(
      state,
      uploadAgentFiles.pending('up-1', { agentId: 'a', files, agent: { isFlow: true } })
    );
    state = flowChatReducer(
      state,
      uploadAgentFiles.rejected(
        null,
        'up-1',
        { agentId: 'a', files, agent: { isFlow: true } },
        { agentId: 'a', error: 'disk full' }
      )
    );
    expect(state.chats.a.fileUploadError).toBe('disk full');
    expect(state.chats.a.uploadedFiles[0].status).toBe('error');
    expect(state.chats.a.uploadedFiles[0].error).toBe('disk full');
  });

  it('uploadAgentFiles.rejected ignores non-flow agents', () => {
    const before = seed();
    const files = [new File(['a'], 'a.txt', { type: 'text/plain' })];
    const state = flowChatReducer(
      before,
      uploadAgentFiles.rejected(
        null,
        'up-2',
        { agentId: 'a', files, agent: { isFlow: false } },
        { agentId: 'a', error: 'x' }
      )
    );
    expect(state).toBe(before);
  });

  // ── resumeFlowExecution thunk: input_required event branch ────────────────
  it('resumeFlowExecution captures awaitingApproval from an input_required event', async () => {
    const chunks = [
      'data: {"type":"event","event":{"event_type":"input_required","node_id":"approve_node","node_name":"Approve","node_type":"human","input_request":{"prompt":"Approve?","input_type":"text","custom_fields":null,"default_value":null,"options":["yes","no"]}},"execution_id":"exec-r"}\n',
      'data: {"type":"event","event":{"event_type":"node_completed","node_id":"approve_node"},"execution_id":"exec-r"}\n',
      'data: [DONE]\n',
    ];
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, body: { getReader: () => sseReader(chunks) } });

    const store = makeStore();
    const result = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-r',
        executionId: 'exec-r',
        nodeId: 'approve_node',
        inputValue: 'approve',
      })
    );
    expect(result.payload.awaitingApproval).toMatchObject({
      nodeId: 'approve_node',
      inputRequest: { prompt: 'Approve?' },
    });
    const messages = store.getState().flowChat.chats['flow-r'].messages;
    expect(messages.some((m) => m.data === 'Approve?')).toBe(true);
  });

  // ── resumeFlowExecution thunk: notification input_required + flow_completed ─
  it('resumeFlowExecution handles notification input_required and flow_completed', async () => {
    const chunks = [
      'data: {"type":"notification","event":{"event_type":"input_required","node_id":"n-not","node_name":"Decide","priority":"high","input_request":{"prompt":"Pick one","input_type":"choice","options":["a","b"]}},"execution_id":"exec-n"}\n',
      'data: {"type":"event","event":{"event_type":"flow_completed"},"status":{"flow_status":"completed"},"execution_id":"exec-n"}\n',
      'data: [DONE]\n',
    ];
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, body: { getReader: () => sseReader(chunks) } });

    const store = makeStore();
    const result = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-n',
        executionId: 'exec-n',
        nodeId: 'n-not',
        inputValue: 'approve',
      })
    );
    expect(result.payload.awaitingApproval).toMatchObject({
      nodeId: 'n-not',
      inputRequest: { prompt: 'Pick one' },
    });
    const messages = store.getState().flowChat.chats['flow-n'].messages;
    expect(messages.some((m) => m.data === 'Pick one')).toBe(true);
    // flow_completed recorded
    expect(store.getState().flowChat.chats['flow-n'].flowExecution.flowStatus).toBe('completed');
  });

  it('resumeFlowExecution rejects when the resume request is not ok', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Bad Gateway' });
    const store = makeStore();
    const action = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-bad',
        executionId: 'exec-bad',
        nodeId: 'n',
        inputValue: 'approve',
      })
    );
    expect(action.type).toBe(`${resumeFlowExecution.typePrefix}/rejected`);
    expect(store.getState().flowChat.chats['flow-bad'].status).toBe('failed');
  });

  it('resumeFlowExecution swallows non-abort stream read errors', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({
          read: () => Promise.reject(new Error('network blip')),
        }),
      },
    });
    const store = makeStore();
    const action = await store.dispatch(
      resumeFlowExecution({
        agentId: 'flow-err',
        executionId: 'exec-err',
        nodeId: 'n',
        inputValue: 'approve',
      })
    );
    // fulfilled despite the read error (it is swallowed)
    expect(action.type).toBe(`${resumeFlowExecution.typePrefix}/fulfilled`);
    expect(action.payload.awaitingApproval).toBeNull();
  });

  // ── watchExecutionConversationStream thunk ───────────────────────────────
  it('watchExecutionConversationStream rejects without agentId/executionId', async () => {
    const store = makeStore();
    const action = await store.dispatch(
      watchExecutionConversationStream({ agentId: '', executionId: '' })
    );
    expect(action.type).toBe(`${watchExecutionConversationStream.typePrefix}/rejected`);
    expect(action.payload.error).toMatch(/requires agentId and executionId/);
  });

  it('watchExecutionConversationStream processes message, notification, and done events', async () => {
    const chunks = [
      'event: message\ndata: {"id":"em-1","message":"Working on it","event_type":"message","execution_id":"exec-w","node_id":"n1","created_at":"2026-06-10T10:00:00Z"}\n\n',
      'event: message\ndata: {"id":"em-skip","event_type":"agent_input","execution_id":"exec-w"}\n\n',
      'event: message\ndata: {"id":"em-not","event_type":"notification","message":"A status note","node_id":"n1","node_name":"Node 1","execution_id":"exec-w","flow_id":"flow-w","created_at":"2026-06-10T10:00:01Z"}\n\n',
      'event: done\ndata: {"status":"completed"}\n\n',
    ];
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, body: { getReader: () => sseReader(chunks) } });

    const store = makeStore();
    // Seed executionId so the trailing done event's completeExecutionConversationStream
    // matches and flips status to succeeded.
    store.dispatch(
      setFlowExecutionSnapshot({ agentId: 'flow-w', executionId: 'exec-w', flowStatus: 'running' })
    );
    const action = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'flow-w', executionId: 'exec-w' })
    );
    expect(action.type).toBe(`${watchExecutionConversationStream.typePrefix}/fulfilled`);
    expect(action.payload).toMatchObject({
      agentId: 'flow-w',
      executionId: 'exec-w',
      reused: false,
    });

    const chat = store.getState().flowChat.chats['flow-w'];
    expect(chat.messages.some((m) => m.data === 'Working on it')).toBe(true);
    expect(chat.messages.some((m) => m.model === 'flow-notification')).toBe(true);
    // done event marked status succeeded (no awaitingApproval)
    expect(chat.status).toBe('succeeded');
  });

  it('watchExecutionConversationStream throws and completes as failed on non-ok response', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Server Error' });
    const store = makeStore();
    const action = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'flow-f', executionId: 'exec-f' })
    );
    expect(action.type).toBe(`${watchExecutionConversationStream.typePrefix}/rejected`);
    expect(action.payload.error).toMatch(/Failed to watch execution/);
    // execution must match to set failed; set snapshot first not needed because
    // completeExecutionConversationStream early-returns when executionId mismatches.
  });

  it('watchExecutionConversationStream reuses an active stream for the same key', async () => {
    // First call establishes an in-flight stream that never resolves read()
    let resolveRead;
    const blockingReader = {
      read: () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
    };
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, body: { getReader: () => blockingReader } });

    const store = makeStore();
    const firstPromise = store.dispatch(
      watchExecutionConversationStream({ agentId: 'flow-reuse', executionId: 'exec-reuse' })
    );

    // give the first dispatch a tick to register the stream key
    await Promise.resolve();
    await Promise.resolve();

    const secondAction = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'flow-reuse', executionId: 'exec-reuse' })
    );
    expect(secondAction.payload).toMatchObject({ reused: true });

    // unblock the first stream so it can finish and clean up
    resolveRead({ done: true, value: undefined });
    await firstPromise;
  });

  it('watchExecutionConversationStream marks failed when a stream read error occurs mid-stream', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: {
        getReader: () => ({
          read: () => Promise.reject(new Error('mid-stream blip')),
        }),
      },
    });
    const store = makeStore();
    // pre-seed flowExecution so completeExecutionConversationStream(status:'failed')
    // matches the executionId and flips status to failed.
    store.dispatch(
      setFlowExecutionSnapshot({
        agentId: 'flow-mid',
        executionId: 'exec-mid',
        flowStatus: 'running',
      })
    );

    const action = await store.dispatch(
      watchExecutionConversationStream({ agentId: 'flow-mid', executionId: 'exec-mid' })
    );
    expect(action.type).toBe(`${watchExecutionConversationStream.typePrefix}/rejected`);
    expect(action.payload.error).toBe('mid-stream blip');
    expect(store.getState().flowChat.chats['flow-mid'].status).toBe('failed');
  });
});
