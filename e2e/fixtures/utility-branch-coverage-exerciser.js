/* global DOMException, File */

import * as pulseTimeline from '/src/lib/pulseTimeline.js';
import * as pulseFilters from '/src/lib/pulse/filters.js';
import * as pulseFlowGraph from '/src/lib/pulse/flowGraph.js';
import * as pulseFlowMemory from '/src/lib/pulse/flowMemory.js';
import * as pulseFlowStats from '/src/lib/pulse/flowStats.js';
import * as pulseFormat from '/src/lib/pulse/format.js';
import * as pulseRunStages from '/src/lib/pulse/runStages.js';
import * as pulseTrends from '/src/lib/pulse/trends.js';
import * as agentAssets from '/src/utils/agent-assets.js';
import * as agentUtil from '/src/utils/agent-util.js';
import * as agentWizard from '/src/utils/agentWizard.js';
import * as ansi from '/src/utils/ansi.js';
import * as chatErrorUtils from '/src/utils/chat-error-utils.js';
import * as chatLoading from '/src/utils/chat-loading.js';
import * as dashboardData from '/src/utils/dashboard-data.js';
import * as documentData from '/src/utils/document-data.js';
import * as flowCompletion from '/src/utils/flow-completion.js';
import * as flowExecutionPayload from '/src/utils/flow-execution-payload.js';
import * as flowUtil from '/src/utils/flow-util.js';
import * as flowDisplay from '/src/utils/flow-stream-display.js';
import * as chunkRecovery from '/src/utils/chunkLoadRecovery.js';
import * as genericUtils from '/src/utils/index.js';
import * as mergeStreamText from '/src/utils/mergeStreamText.js';
import * as oauth from '/src/utils/oauth.js';
import * as profileUtils from '/src/utils/profile.js';
import * as tracebackParser from '/src/utils/tracebackParser.js';
import * as vaultCache from '/src/utils/vault-cache.js';
import * as vaultMentions from '/src/utils/vault-mentions.js';
import { parseSseResponseBuffer } from '/src/hooks/useSSE.js';
import * as flowNormalizers from '/src/components/flow-builder/normalizers.js';
import * as flowUtils from '/src/components/flow-builder/utils.js';

const stats = () => ({
  calls: 0,
  chunkRecoveries: 0,
  flowDisplays: 0,
  pipelineSteps: 0,
  failures: [],
});

function record(summary, label, fn) {
  try {
    const value = fn();
    summary.calls += 1;
    return value;
  } catch (error) {
    summary.failures.push(`${label}: ${error?.message || String(error)}`);
    return null;
  }
}

async function recordAsync(summary, label, fn) {
  try {
    const value = await fn();
    summary.calls += 1;
    return value;
  } catch (error) {
    summary.failures.push(`${label}: ${error?.message || String(error)}`);
    return null;
  }
}

const toolEvent = (tool) => ({
  event_type: 'agent.message',
  occurred_at: '2026-06-18T00:00:00.000Z',
  message: JSON.stringify(tool),
});

const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();

function exercisePulseTimeline(summary) {
  const searchReplace =
    '<<<<<<< SEARCH\n:start_line:10\n-------\nalpha\nold\nomega\n=======\nalpha\nnew\nomega\n>>>>>>> REPLACE';
  const unified = pulseTimeline.searchReplaceToUnified(searchReplace);
  const events = [
    toolEvent({ tool: 'read_file', path: 'src/a.js' }),
    toolEvent({ tool: 'readFile', batchFiles: [{ path: 'src/b.js' }, { path: 'src/c.js' }] }),
    toolEvent({ tool: 'apply_diff', path: 'src/d.js', diff: unified }),
    toolEvent({ tool: 'new_file', path: 'src/e.js' }),
    toolEvent({ tool: 'execute_command', command: 'npm test' }),
    toolEvent({ tool: 'search_files', query: 'coverage' }),
    toolEvent({ tool: 'list_files', path: 'src' }),
    toolEvent({
      tool: 'update_todo_list',
      content: '- [x] done\n- [ ] pending\n- [~] active',
    }),
    toolEvent({ toolName: 'browser_search', arguments: { query: 'docs' } }),
    toolEvent({ tool: 'attempt_completion', result: 'done' }),
    toolEvent({ tool: 'switchMode', mode: 'code' }),
    toolEvent({ tool: 'somethingElse', value: 1 }),
    { event_type: 'agent.message', message: 'Let me think about this approach.' },
    { event_type: 'agent.message', message: 'Work only in the repository.' },
    { event_type: 'session.created' },
    { event_type: 'session.queued' },
    { event_type: 'job.claimed' },
    { event_type: 'runner.update', title: 'Agent started working' },
    { event_type: 'task.completed' },
    { event_type: 'x', status: 'error' },
    { event_type: 'agent.taskTokenUsageUpdated' },
  ];

  record(summary, 'mergeTimelineEvents-empty', () => pulseTimeline.mergeTimelineEvents([], events));
  record(summary, 'mergeTimelineEvents-dedupe', () =>
    pulseTimeline.mergeTimelineEvents(events.slice(0, 3), events.slice(2, 6))
  );
  record(summary, 'eventTimeLabel-empty', () => pulseTimeline.eventTimeLabel({}));
  record(summary, 'eventTimeLabel-created', () =>
    pulseTimeline.eventTimeLabel({ created_at: '2026-06-18T00:00:00.000Z' })
  );
  record(summary, 'parseToolPayload-null', () => pulseTimeline.parseToolPayload('hello'));
  record(summary, 'parseToolPayload-tool', () =>
    pulseTimeline.parseToolPayload('{"tool":"read_file","path":"a.js"}')
  );
  record(summary, 'parseToolPayload-truncated-tool', () =>
    pulseTimeline.parseToolPayload('{"tool":"execute_command",')
  );
  record(summary, 'parseToolPayload-truncated-mcp', () =>
    pulseTimeline.parseToolPayload('{"type":"use_mcp_tool","toolName":"serper",')
  );
  record(summary, 'searchReplaceToUnified', () => unified);
  record(summary, 'searchReplaceToUnified-plain', () => pulseTimeline.searchReplaceToUnified('plain'));
  record(summary, 'diffStats', () => pulseTimeline.diffStats('--- a\n+++ b\n-old\n+new\n context'));
  events.forEach((event, index) => {
    record(summary, `summarizeEvent-${index}`, () => pulseTimeline.summarizeEvent(event));
  });
  record(summary, 'stripFlowPreamble-empty', () => pulseTimeline.stripFlowPreamble(''));
  record(summary, 'stripFlowPreamble-with-prefix', () =>
    pulseTimeline.stripFlowPreamble('Flow execution started\n\nFinal answer')
  );
  record(summary, 'coalesceSteps-read', () =>
    pulseTimeline.coalesceSteps([
      { kind: 'read', files: ['a.js'], time: 't1' },
      { kind: 'read', files: ['b.js'], time: 't2' },
      { kind: 'milestone', title: 'Session created', time: 't3' },
      { kind: 'command', command: 'npm test', time: 't4' },
      { kind: 'command', detail: 'npm run lint', time: 't5' },
      { kind: 'mcp', detail: 'serper', time: 't6' },
      { kind: 'mcp', title: '', time: 't7' },
    ])
  );
  record(summary, 'coalesceSteps-plan', () =>
    pulseTimeline.coalesceSteps([
      { kind: 'plan', detail: 'v1', todos: [{ content: 'a', status: 'pending' }], time: 't1' },
      { kind: 'plan', detail: 'v2', todos: [], time: 't2' },
    ])
  );
  const pipeline = record(summary, 'buildPipeline', () => pulseTimeline.buildPipeline(events));
  summary.pipelineSteps = pipeline?.steps?.length || 0;
}

function exerciseFlowStreamDisplay(summary) {
  const cases = [
    null,
    {},
    { event_id: 'skip-1', type: 'event', event: { event_type: 'stream_complete' } },
    {
      event_id: 'node-start',
      execution_id: 'exec-1',
      timestamp: '2026-06-03T09:53:38Z',
      status: { flow_status: 'running', progress: { completed_nodes: 1, total_nodes: 23 } },
      type: 'event',
      event: {
        event_type: 'node_started',
        node_id: 'parse_user_input',
        node_name: 'Parse User Input',
        node_type: 'agent_call',
        node_input: { node_config: { password: 'secret', message: 'Parse alert' } },
      },
    },
    {
      event_id: 'node-complete',
      type: 'event',
      status: { flow_status: 'completed' },
      event: {
        event_type: 'node_completed',
        node_name: 'Done Node',
        node_output: '{"success":true,"token":"abc"}',
      },
    },
    {
      event_id: 'node-failed',
      type: 'event',
      status: { flow_status: 'failed' },
      event: {
        event_type: 'node_failed',
        node_name: 'Upload',
        node_type: 'code_block',
        node_error: 'SyntaxError',
      },
    },
    {
      event_id: 'node-error',
      type: 'event',
      event: { event_type: 'node_error', node_name: 'Runtime', error: { message: 'boom' } },
    },
    {
      event_id: 'tool-start',
      type: 'event',
      event: {
        event_type: 'tool_call_start',
        tool_call: { name: 'execute_remote_command', arguments: { api_key: 'secret' } },
      },
    },
    {
      event_id: 'tool-result',
      type: 'event',
      event: {
        event_type: 'tool_call_result',
        node_output: { name: 'execute_remote_command', result: { stdout: 'ok', token: 'abc' } },
      },
    },
    {
      event_id: 'approval',
      type: 'event',
      event: {
        event_type: 'input_required',
        node_name: 'Approve',
        input_request: { prompt: 'Approve?', options: ['yes', 'no'] },
      },
    },
    {
      event_id: 'notification',
      type: 'notification',
      event: { event_type: 'scale_recommendation', priority: 'high' },
      message: { show_in_conversation: true, content: 'Scale recommendation ready' },
    },
    { event_id: 'agent-input', type: 'event', event: { event_type: 'agent_input', message: 'input' } },
    {
      event_id: 'agent-thinking',
      type: 'event',
      event: { event_type: 'agent_thinking', message: { message: 'thinking' } },
    },
    { event_id: 'domain', type: 'event', event: { event_type: 'jira_ticket_created', message: 'Jira' } },
    { event_id: 'debug', type: 'event', event: { event_type: 'debug_tick', priority: 'low' } },
    { event_id: 'sub', type: 'event', event: { event_type: 'subscription_started' } },
    { event_id: 'flow-start', type: 'event', event: { event_type: 'flow_started' } },
    { event_id: 'flow-done', type: 'event', status: { flow_status: 'completed' }, event: { event_type: 'flow_completed' } },
    { event_id: 'flow-failed', type: 'event', status: { flow_status: 'failed' }, event: { event_type: 'flow_failed' } },
  ];

  record(summary, 'resolveFlowStreamEventType', () =>
    flowDisplay.resolveFlowStreamEventType({
      type: 'event',
      event: { event_type: 'node_started', type: 'node_started_fallback' },
    })
  );
  cases.forEach((event, index) => {
    const out = record(summary, `normalizeFlowStreamDisplayEvent-${index}`, () =>
      flowDisplay.normalizeFlowStreamDisplayEvent(event)
    );
    if (out) summary.flowDisplays += 1;
  });
}

async function exerciseChunkRecovery(summary) {
  const listeners = {};
  const replaced = [];
  const fakeWindow = {
    name: '',
    __AZIRON_RELEASE__: { release: 'rel-1' },
    location: {
      href: 'https://app.test/dashboard?x=1#hash',
      replace: (url) => replaced.push(url),
    },
    history: {
      state: { ok: true },
      replaceState: (...args) => replaced.push(args.join('|')),
    },
    sessionStorage: {
      data: {},
      getItem(key) {
        return this.data[key] || null;
      },
      setItem(key, value) {
        this.data[key] = value;
      },
    },
    caches: {
      keys: async () => ['a', 'b'],
      delete: async () => true,
    },
    addEventListener: (type, handler) => {
      listeners[type] = handler;
    },
    removeEventListener: (type) => {
      delete listeners[type];
    },
  };
  const navigatorObject = {
    serviceWorker: {
      getRegistrations: async () => [{ unregister: async () => true }],
    },
  };

  record(summary, 'isDynamicImportChunkError-message', () =>
    chunkRecovery.isDynamicImportChunkError({ message: 'Loading chunk 4 failed' })
  );
  record(summary, 'isDynamicImportChunkError-nested', () =>
    chunkRecovery.isDynamicImportChunkError({
      reason: { message: 'Failed to fetch dynamically imported module' },
    })
  );
  record(summary, 'isDynamicImportChunkError-false', () =>
    chunkRecovery.isDynamicImportChunkError({ message: 'ordinary error' })
  );
  record(summary, 'buildChunkRecoveryUrl', () =>
    chunkRecovery.buildChunkRecoveryUrl('https://app.test/a?b=1', 'rel-1', 7)
  );
  record(summary, 'stripChunkRecoverySearchParam-false', () =>
    chunkRecovery.stripChunkRecoverySearchParam({
      locationObject: { href: 'https://app.test/a' },
      historyObject: fakeWindow.history,
    })
  );
  record(summary, 'stripChunkRecoverySearchParam-true', () =>
    chunkRecovery.stripChunkRecoverySearchParam({
      locationObject: { href: 'https://app.test/a?aziron_chunk_reload=r:1#x' },
      historyObject: fakeWindow.history,
    })
  );
  chunkRecovery.__resetChunkLoadRecoveryForTests();
  const recovered = await recordAsync(summary, 'recoverFromChunkLoadError-first', () =>
    chunkRecovery.recoverFromChunkLoadError(
      { message: 'Failed to fetch dynamically imported module' },
      { windowObject: fakeWindow, navigatorObject, release: 'rel-1', now: () => 9 }
    )
  );
  if (recovered) summary.chunkRecoveries += 1;
  const guarded = await recordAsync(summary, 'recoverFromChunkLoadError-guarded', () =>
    chunkRecovery.recoverFromChunkLoadError(
      { message: 'Failed to fetch dynamically imported module' },
      { windowObject: fakeWindow, navigatorObject, release: 'rel-1', now: () => 10 }
    )
  );
  if (guarded) summary.chunkRecoveries += 1;
  record(summary, 'installChunkLoadRecoveryListeners', () => {
    const cleanup = chunkRecovery.installChunkLoadRecoveryListeners({ windowObject: fakeWindow });
    listeners.error?.({ error: { message: 'ordinary error' } });
    listeners.unhandledrejection?.({ reason: { message: 'ordinary error' } });
    listeners['vite:preloadError']?.({
      preventDefault: () => {
        summary.calls += 1;
      },
      payload: { message: 'ordinary error' },
    });
    cleanup();
    return true;
  });
}

function exerciseSseAndFlowBuilder(summary) {
  [
    'data: hello',
    ': comment\n\n',
    'event: ping\ndata: 1\n\nevent: notification\ndata: {"id":1}\nid: e2\n\ndata: partial',
    'data\nfoo: bar\ndata: line2\n\n',
    'event:\ndata: x\n\n',
  ].forEach((buffer, index) => {
    record(summary, `parseSseResponseBuffer-${index}`, () =>
      parseSseResponseBuffer(buffer, 'https://x.test')
    );
  });

  const nodes = [
    { id: 'a', type: 'input', position: { x: 0, y: 0 }, data: { nodeType: 'input', label: 'Input' } },
    {
      id: 'b',
      type: 'agent',
      position: { x: 300, y: 0 },
      measured: { width: 240, height: 100 },
      data: { nodeType: 'agent_call', label: 'Agent', icon: 'brain' },
    },
    { id: 'c', type: 'if_else', position: { x: 300, y: 220 }, data: { nodeType: 'if_else', label: 'Branch' } },
  ];
  const edges = [
    { id: 'e-a-b', source: 'a', target: 'b' },
    { id: 'e-b-c', source: 'b', target: 'c', sourceHandle: 'success' },
  ];

  [
    () => flowUtils.getRawDynamicIcon('approve alert', 'human_approval'),
    () => flowUtils.getRawDynamicIcon('', 'webhook'),
    () => flowUtils.getUniqueDynamicIcon('b', 'agent', 'agent_call', nodes),
    () => flowUtils.generateId('node'),
    () => flowUtils.resolveRelativeHandleSide({ sourceNode: nodes[0], targetNode: nodes[1] }),
    () => flowUtils.resolveRelativeHandleSide({ sourceNode: nodes[1], targetNode: nodes[2] }),
    () => flowUtils.resolveConnectionHandles({ source: 'a', target: 'b' }, new Map(nodes.map((n) => [n.id, n]))),
    () => flowUtils.resolveRenderableEdgeHandles({ edge: edges[1], nodes }),
    () => flowUtils.normalizeFlowVariableTypeLabel('secret_string'),
    () => flowUtils.reconcileFlowVariableType({ type: 'text', secret: true }),
    () => flowUtils.normalizeFlowVariableEntry({ key: 'API_KEY', value: 'secret', type: 'secret' }),
    () => flowUtils.normalizeFlowVariables([{ key: 'A', value: '1' }, { name: 'B', default_value: 2 }]),
    () => flowUtils.getFlowVariableEffectiveValueFromEntry({ value: '', defaultValue: 'fallback' }),
    () => flowUtils.serializeFlowVariablesForBackend([{ key: 'A', value: '1', type: 'text' }]),
    () => flowUtils.unwrapFlowResponse({ data: { data: { id: 'flow-1' } } }),
    () => flowUtils.syncScheduleConfigFromVariables({ variables: [{ key: 'CRON', value: '0 0 * * *' }] }),
    () => flowUtils.buildBackendFlowPayload({ nodes, edges, flowMetadata: { name: 'Coverage' } }),
    () => flowUtils.buildNode('agent_call', { x: 10, y: 20 }, { data: { label: 'Coverage Agent' } }),
    () => flowUtils.convertBackendFlowToReactFlow({ id: 'flow-1', nodes, edges }),
    () => flowUtils.createDefaultFlow(),
    () => flowUtils.validateConnection({ source: 'a', target: 'b' }, nodes, edges),
    () => flowUtils.validateConnection({ source: 'a', target: 'a' }, nodes, edges),
    () => flowUtils.analyzeDependencies(nodes, edges),
    () => flowUtils.evaluateFormulaExpression('1 + 2 * 3'),
    () => {
      try {
        return flowUtils.evaluateFormulaExpression('bad + value');
      } catch (error) {
        return { expectedError: error?.message || String(error) };
      }
    },
    () => flowUtils.serializeFlow(nodes, edges, { name: 'Coverage' }),
    () => flowUtils.loadFlow({ nodes, edges, metadata: { name: 'Loaded' } }),
    () => flowUtils.buildNodeDataFromSelection('agent_call', { id: 'agent-1', name: 'Agent' }),
    () => flowUtils.getHashedIconIndex('coverage'),
    () => flowUtils.getHashedAccentIndex('coverage'),
    () => flowUtils.toFormulaNumber('1,234.5'),
    () => flowUtils.toFormulaNumber('bad'),
    () => flowUtils.formatLogTime('2026-06-18T00:00:00.000Z'),
    () => flowUtils.formatLogTime('bad'),
    () => flowUtils.getLogDotClass('node_failed'),
    () => flowUtils.getLogDotClass('node_completed'),
    () => flowUtils.getExecutionDurationMs({ started_at: '2026-06-18T00:00:00Z', completed_at: '2026-06-18T00:01:00Z' }),
    () => flowUtils.formatDurationLabel(61000),
    () => flowUtils.formatDurationLabel(null),
    () => flowUtils.getTimeAgo(new Date(Date.now() - 60_000).toISOString()),
  ].forEach((fn, index) => record(summary, `flowUtils-${index}`, fn));
}

function exerciseNormalizers(summary) {
  const executionMessages = [
    {
      id: 'm1',
      event_type: 'input_required',
      execution_id: 'exec-1',
      node_id: 'node-input',
      node_name: 'Approval',
      message: 'Approve?',
      metadata: { input_type: 'text', options: ['yes', 'no'] },
      created_at: '2026-06-18T00:00:00Z',
    },
    {
      id: 'm2',
      event_type: 'node_completed',
      execution_id: 'exec-1',
      node_id: 'node-agent',
      node_name: 'Agent',
      node_output: { answer: 42 },
      created_at: '2026-06-18T00:01:00Z',
    },
    {
      id: 'm3',
      event_type: 'node_failed',
      execution_id: 'exec-1',
      node_id: 'node-code',
      node_name: 'Code',
      metadata: { error: 'boom' },
      created_at: '2026-06-18T00:02:00Z',
    },
  ];
  const events = executionMessages.map((message) => ({ data: message }));
  [
    () => flowNormalizers.unwrapFlowPayload({ data: { data: { id: 'flow-1' } } }),
    () => flowNormalizers.normalizeFlowsListResponse({ data: [{ id: 'flow-1' }] }),
    () => flowNormalizers.normalizeFlowsListResponse({ results: [{ id: 'flow-2' }] }),
    () => flowNormalizers.normalizeFlowVersionOptions({ versions: [{ id: 'v1' }, 'v2'] }),
    () => flowNormalizers.normalizeFlowExecutionHistory({ data: [{ id: 'exec-1', status: 'completed' }] }),
    () => flowNormalizers.normalizeExecutionConversationPayload({ messages: executionMessages }),
    () => flowNormalizers.normalizeExecutionConversationPayload(events),
    () => flowNormalizers.normalizeFlowStatusFromExecution('SUCCESS'),
    () => flowNormalizers.normalizeFlowStatusFromExecution({ status: 'failed' }),
    () => flowNormalizers.resolveFlowBadgeStatus('running', true),
    () => flowNormalizers.resolveFlowBadgeStatus('failed', false),
    () => flowNormalizers.getFlowEdgeStatus('completed'),
    () => flowNormalizers.getFlowEdgeStatus('failed'),
    () => flowNormalizers.buildFlowEdgeStatusMap({ edges: [{ id: 'e1', source: 'node-input', target: 'node-agent' }], events }),
    () =>
      flowNormalizers.normalizeExecutionDetailToFlowSnapshot(
        { flow: { nodes: [{ id: 'node-input' }], edges: [] }, messages: executionMessages },
        { nodes: [{ id: 'node-input' }] }
      ),
    () => flowNormalizers.inferNodeStatusFromConversationEvent('input_required', 'running'),
    () => flowNormalizers.inferNodeStatusFromConversationEvent('node_completed', 'completed'),
    () => flowNormalizers.inferNodeStatusFromConversationEvent('node_failed', 'failed'),
    () => flowNormalizers.buildChatMessagesFromExecutionConversation(executionMessages),
    () =>
      flowNormalizers.buildFlowEventsFromExecutionConversation(executionMessages, {
        executionId: 'exec-1',
        flowStatus: 'running',
      }),
    () =>
      flowNormalizers.backfillCompletedAncestorEvents({
        events,
        nodes: [{ id: 'node-input' }, { id: 'node-agent' }],
        edges: [{ source: 'node-input', target: 'node-agent' }],
        executionId: 'exec-1',
        flowStatus: 'completed',
      }),
    () =>
      flowNormalizers.markAllNodesCompletedForExecution({
        events,
        nodes: [{ id: 'node-input' }, { id: 'node-agent' }],
        executionId: 'exec-1',
        flowStatus: 'completed',
      }),
  ].forEach((fn, index) => record(summary, `normalizers-${index}`, fn));
}

async function exerciseGenericUtilityModules(summary) {
  record(summary, 'generic-formatStatus', () => genericUtils.formatStatus('queued'));
  [
    null,
    new DOMException('aborted', 'AbortError'),
    { message: 'Aborted' },
    { message: 'not aborted' },
  ].forEach((error, index) => {
    record(summary, `generic-isAbortError-${index}`, () => genericUtils.isAbortError(error));
  });
  record(summary, 'generic-sanitizeHTML-defaults', () =>
    genericUtils.sanitizeHTML('<section><script>bad()</script><a href="/x">ok</a></section>')
  );
  record(summary, 'generic-sanitizeHTML-override', () =>
    genericUtils.sanitizeHTML('<em data-x="1">safe</em>', { ALLOWED_TAGS: ['em'] })
  );
  await recordAsync(summary, 'generic-convertToBase64', () =>
    genericUtils.convertToBase64(new File(['hello'], 'hello.txt', { type: 'text/plain' }))
  );
  [
    'report.PDF',
    'archive',
    'complex.name.csv',
    '',
  ].forEach((name, index) => {
    record(summary, `generic-getFileExtension-${index}`, () => genericUtils.getFileExtension(name));
  });
  [
    '',
    'safe-report.pdf',
    'unsafe/<name>?.pdf',
    `${'long-file-name-'.repeat(8)}.docx`,
  ].forEach((name, index) => {
    record(summary, `generic-sanitizeFileName-${index}`, () => genericUtils.sanitizeFileName(name));
  });
  [
    '',
    'CSV',
    'application/pdf',
    'application/vnd.unknown',
  ].forEach((fileType, index) => {
    record(summary, `generic-normalizeFileType-${index}`, () => genericUtils.normalizeFileType(fileType));
  });
  record(summary, 'generic-getConvertedFilename-required-only', () =>
    genericUtils.getConvertedFilename('', 'docx')
  );
  record(summary, 'generic-getConvertedFilename-known-ext', () =>
    genericUtils.getConvertedFilename('resume.pdf', 'docx')
  );
  record(summary, 'generic-getConvertedFilename-unknown-ext', () =>
    genericUtils.getConvertedFilename('resume.bin', 'pdf')
  );
  [
    new File(['small'], 'small.pdf', { type: 'application/pdf' }),
    new File(['plain'], 'notes.txt', { type: '' }),
    new File(['bad'], 'bad.exe', { type: 'application/x-msdownload' }),
    new File([new Uint8Array(1024 * 1024 + 1)], 'large.pdf', { type: 'application/pdf' }),
  ].forEach((file, index) => {
    record(summary, `generic-validateFile-${index}`, () =>
      genericUtils.validateFile(file, {
        maxSizeMB: 1,
        allowedMimeTypes: ['application/pdf'],
        acceptedExtensions: '.pdf,.txt',
      })
    );
  });

  [
    '\u001b[31mred\u001b[0m',
    '',
    '<tag>',
  ].forEach((value, index) => {
    record(summary, `ansi-toHtml-${index}`, () => ansi.ansiToHtml(value));
    record(summary, `ansi-strip-${index}`, () => ansi.stripAnsi(value));
  });

  [
    ['', 'alpha'],
    ['alpha', ''],
    ['alpha', 'alphabet'],
    ['hello world', 'world'],
    ['abcde', 'def'],
    ['abc', 'xyz'],
  ].forEach(([existing, incoming], index) => {
    record(summary, `mergeStreamText-${index}`, () =>
      mergeStreamText.mergeStreamText(existing, incoming)
    );
  });

  [
    '',
    'plain text',
    'Traceback (most recent call last):\n  File "app.py", line 12, in run\nValueError: bad',
    '\u001b[31mRuntimeError: boom\u001b[0m',
  ].forEach((text, index) => {
    record(summary, `traceback-parse-${index}`, () => tracebackParser.parseTraceback(text));
  });
  record(summary, 'traceback-detect-lines', () =>
    tracebackParser.detectErrorInLines([
      'Traceback (most recent call last):',
      '  File "worker.py", line 8',
      'KeyboardInterrupt: stop',
    ])
  );
  record(summary, 'traceback-detect-empty', () => tracebackParser.detectErrorInLines([]));

  [
    { avatar: 'abc123', name: 'Ada' },
    { avatar: 'data:image/png;base64,abc123', name: 'Grace' },
    { name: 'Bot' },
    null,
  ].forEach((agent, index) => {
    record(summary, `agentAssets-avatar-${index}`, () => agentAssets.getAgentAvatar(agent));
    record(summary, `agentAssets-src-${index}`, () => agentAssets.getAgentAvatarSrc(agent));
    record(summary, `agentAssets-alt-${index}`, () => agentAssets.getAgentAvatarAlt(agent));
  });

  [
    { chunk: { event_type: 'delta', content: 'chunk text' } },
    { type: 'message', message: 'event message' },
    { content: 'direct content' },
    {},
  ].forEach((event, index) => {
    const payload = record(summary, `agentUtil-payload-${index}`, () =>
      agentUtil.resolveAgentStreamPayload(event)
    );
    record(summary, `agentUtil-type-${index}`, () =>
      agentUtil.resolveAgentStreamEventType(event, payload)
    );
    record(summary, `agentUtil-content-${index}`, () =>
      agentUtil.resolveAgentStreamContent(event, payload)
    );
  });
  record(summary, 'agentUtil-formatCreatedDate-valid', () =>
    agentUtil.formatCreatedDate('2026-06-18T00:00:00Z')
  );
  record(summary, 'agentUtil-formatCreatedDate-invalid', () => agentUtil.formatCreatedDate('bad'));

  [
    null,
    new DOMException('aborted', 'AbortError'),
    { code: 20 },
    { message: 'Request aborted by user' },
    { response: { data: { message: 'server message' } } },
    { response: { data: { error: 'server error' } } },
    { response: { data: { detail: 'deep detail' } } },
    { message: 'plain message' },
  ].forEach((error, index) => {
    record(summary, `chatErrorUtils-extract-${index}`, () =>
      chatErrorUtils.extractErrorMessage(error, 'fallback message')
    );
    record(summary, `chatErrorUtils-isAbort-${index}`, () => chatErrorUtils.isAbortError(error));
  });

  [
    0,
    1,
    -2,
    99,
  ].forEach((count, index) => {
    record(summary, `chatLoading-${index}`, () => chatLoading.getLoadingMessage(count));
  });
  [
    { firstName: 'ada', lastName: 'lovelace' },
    { username: 'grace_hopper' },
    { email: 'user@example.test' },
    {},
  ].forEach((profile, index) => {
    record(summary, `profile-initials-${index}`, () => profileUtils.getInitials(profile));
  });
  record(summary, 'profile-formatValue-empty', () => profileUtils.formatValue(''));
  record(summary, 'profile-formatValue-present', () => profileUtils.formatValue('value'));

  record(summary, 'vaultCache-clear', () => vaultCache.clearVaultCache());
  record(summary, 'vaultCache-isCacheValid-empty', () => vaultCache.isCacheValid(null));
  record(summary, 'vaultCache-isCacheValid-expired', () =>
    vaultCache.isCacheValid({ timestamp: Date.now() - 10 * 60 * 1000 })
  );
  record(summary, 'vaultCache-set', () => vaultCache.setCachedValue('API_KEY', 'secret'));
  record(summary, 'vaultCache-has', () => vaultCache.hasCachedValue('API_KEY'));
  record(summary, 'vaultCache-get', () => vaultCache.getCachedValue('API_KEY'));
  record(summary, 'vaultCache-invalidate-empty', () => vaultCache.invalidateVaultCache(''));
  record(summary, 'vaultCache-invalidate-key', () => vaultCache.invalidateVaultCache('API_KEY'));
  [
    ['Use /API_KEY now', ['API_KEY']],
    ['Skip /MISSING now', ['API_KEY']],
    ['https://example.test/API_KEY path /TOKEN', null],
    ['', null],
  ].forEach(([message, keys], index) => {
    record(summary, `vaultMentions-${index}`, () => vaultMentions.convertVaultMentions(message, keys));
  });
}

function exerciseDocumentAndPayloadUtilities(summary) {
  [
    null,
    '',
    '{"metadata":{"viewType":"preview"},"name":"Resume"}',
    'prefix {"metadata":{"type":"resume","filename":"cv.pdf"},"name":"CV"} suffix',
    '```json\n{"payload":{"metadata":{"viewType":"preview"},"name":"Nested"}}\n```',
    { metadata: { type: 'document', filename: 'doc.pdf' }, name: 'Doc' },
    { payload: { metadata: { viewType: 'preview' }, name: 'Payload' } },
    { name: 'Has data', data: { rows: [] } },
    { name: 'No data' },
  ].forEach((raw, index) => {
    record(summary, `documentData-extract-${index}`, () => documentData.extractDocumentData(raw));
  });
  [
    null,
    'plain',
    '{"metadata":{"viewType":"preview"}}',
  ].forEach((content, index) => {
    record(summary, `documentData-markers-${index}`, () =>
      documentData.hasDocumentDataMarkers(content)
    );
  });

  const circularPayload = { name: 'circular' };
  circularPayload.self = circularPayload;
  [
    { token: 'abc', nested: { api_key: 'key', value: 1 }, list: [{ password: 'pw' }] },
    ['a', { secret: 'b' }],
    null,
  ].forEach((payload, index) => {
    record(summary, `flowExecution-redact-${index}`, () =>
      flowExecutionPayload.redactExecutionPayload(payload)
    );
  });
  [
    undefined,
    null,
    '{"token":"abc","value":1}',
    '[{"apiKey":"abc"}]',
    '{bad json',
    circularPayload,
  ].forEach((payload, index) => {
    record(summary, `flowExecution-format-${index}`, () =>
      flowExecutionPayload.formatExecutionPayload(payload)
    );
  });
  record(summary, 'flowExecution-payloadMarkdown', () =>
    flowExecutionPayload.toPayloadMarkdown({ password: 'pw', value: 1 })
  );
  record(summary, 'flowExecution-codeMarkdown-default', () =>
    flowExecutionPayload.toCodeMarkdown('\nconsole.log(1)\n', '')
  );
  [
    null,
    { node_config: { code: 'return 1;', language: 'javascript' } },
    { node_config: { code: '   ', language: 'python' } },
  ].forEach((nodeInput, index) => {
    record(summary, `flowExecution-extractCode-${index}`, () =>
      flowExecutionPayload.extractNodeInputConfigCode(nodeInput)
    );
  });
  [
    {},
    { nodeInput: { a: 1 }, nodeOutput: { b: 2 } },
    { nodeInput: { node_config: { code: 'print(1)', language: 'python' } }, isFailed: true },
  ].forEach((payload, index) => {
    record(summary, `flowExecution-sections-${index}`, () =>
      flowExecutionPayload.resolveExecutionPayloadSections(payload)
    );
  });

  [
    { flowStatus: 'failed' },
    { flowStatus: 'error', errorMessage: 'bad' },
    { flowStatus: 'cancelled' },
    { flowStatus: 'completed' },
    { flowStatus: 'running', hasReceivedData: false },
    {},
  ].forEach((payload, index) => {
    record(summary, `flowCompletion-content-${index}`, () =>
      flowCompletion.resolveFlowCompletionContent(payload)
    );
    record(summary, `flowCompletion-response-${index}`, () =>
      flowCompletion.buildFlowCompletionResponse({ ...payload, data: { id: index } })
    );
  });
  [
    [{ status: { flow_status: 'FAILED' }, event: { error: 'flow boom' } }, 'flow_failed'],
    [{ event: { node_error: 'node boom' } }, 'node_failed'],
    [{ message: { content: 'message boom' } }, 'flow_error'],
    [{ status: { flow_status: 'running' } }, 'node_started'],
  ].forEach(([parsed, eventType], index) => {
    record(summary, `flowCompletion-eventState-${index}`, () =>
      flowCompletion.extractFlowEventState(parsed, eventType)
    );
  });
  [
    [{ model: 'chat' }, 'Flow execution completed'],
    [{ model: 'flow', metadata: { flowStatus: 'failed' } }, 'ignored'],
    [{ model: 'flow', metadata: { flowStatus: 'cancelled' } }, '❌ cancelled by user'],
    [{ model: 'flow', metadata: { flowStatus: 'error' } }, '⚠️ with errors'],
    [{ model: 'flow', metadata: { flowStatus: 'completed' } }, '✅ done'],
    [{ model: 'flow', metadata: {} }, 'Flow failed'],
    [{ model: 'flow', metadata: {} }, 'Flow execution completed without notifications'],
  ].forEach(([message, content], index) => {
    record(summary, `flowCompletion-statusMessage-${index}`, () =>
      flowCompletion.parseFlowStatusMessage(message, content)
    );
  });
}

function exercisePulsePureModules(summary) {
  const inbox = [
    {
      id: 1,
      title: 'Critical outage',
      labels: ['sev1'],
      created_at: daysAgo(1),
      repo_full_name: 'aziron/ui',
      assignee: 'ada',
      item_type: 'issue',
      status: 'new',
    },
    {
      id: 2,
      title: 'Small chore',
      labels: ['low'],
      created_at: daysAgo(2),
      repo_full_name: 'aziron/api',
      author: 'grace',
      item_type: 'pull_request',
      status: 'completed',
    },
    {
      id: 3,
      title: 'Medium bug',
      labels: ['bug'],
      created_at: daysAgo(4),
      repo_full_name: '',
      author: 'linus',
      item_type: 'incident',
      status: 'failed',
    },
  ];

  [
    { labels: ['critical'] },
    { labels: ['urgent'] },
    { labels: ['bug'] },
    { labels: ['chore'] },
    { labels: [] },
  ].forEach((item, index) => {
    record(summary, `pulseFormat-deriveSeverity-${index}`, () => pulseFormat.deriveSeverity(item));
  });
  [
    daysAgo(1),
    '',
    'bad-date',
  ].forEach((value, index) => {
    record(summary, `pulseFormat-relativeTime-${index}`, () => pulseFormat.relativeTime(value));
  });
  record(summary, 'pulseFormat-sortInbox', () => pulseFormat.sortInbox(inbox));
  [
    '@octocat',
    'first last',
    '',
  ].forEach((login, index) => {
    record(summary, `pulseFormat-githubAvatarUrl-${index}`, () =>
      pulseFormat.githubAvatarUrl(login)
    );
  });
  [
    'Ada Lovelace',
    'grace_hopper',
    '',
  ].forEach((name, index) => {
    record(summary, `pulseFormat-initials-${index}`, () => pulseFormat.initials(name));
  });
  ['critical', 'error', 'warning', 'info', 'unknown'].forEach((severity, index) => {
    record(summary, `pulseFormat-findingTone-${index}`, () => pulseFormat.findingTone(severity));
  });
  record(summary, 'pulseFormat-filterInbox-all', () =>
    pulseFormat.filterInbox(inbox, pulseFilters.emptyFilters())
  );
  record(summary, 'pulseFormat-filterInbox-narrow', () =>
    pulseFormat.filterInbox(inbox, {
      type: 'issue',
      repos: new Set(['aziron/ui']),
      statuses: new Set(['new']),
      severities: new Set(['P0']),
      q: 'outage ada',
    })
  );
  record(summary, 'pulseFormat-groupByRepo', () =>
    pulseFormat.groupByRepo(
      inbox,
      [{ repo_full_name: 'aziron/api' }, { repo_full_name: 'aziron/ui' }],
      ['aziron/empty']
    )
  );

  [
    'dispatched',
    'running',
    'completed',
    'failed',
    'unknown',
    '',
  ].forEach((status, index) => {
    record(summary, `pulseFlowGraph-stageStatus-${index}`, () =>
      pulseFlowGraph.stageStatusLabel(status)
    );
  });
  record(summary, 'pulseFlowGraph-autoFix', () =>
    pulseFlowGraph.pulseGraphToReactFlow(pulseFlowGraph.AUTO_FIX_FLOW, {
      currentNodeId: 'architect',
      stageByNode: {
        rca: { status: 'completed', session_id: 's1' },
        architect: { status: 'dispatched', session_id: 's2' },
        qa: { status: 'failed', session_id: 's3' },
      },
    })
  );
  record(summary, 'pulseFlowGraph-empty', () => pulseFlowGraph.pulseGraphToReactFlow(null));
  record(summary, 'pulseFlowGraph-unreached', () =>
    pulseFlowGraph.pulseGraphToReactFlow({
      entry: 'b',
      nodes: [
        { id: 'a', mode: 'custom' },
        { id: 'b', mode: '', label: '' },
        { id: 'c', mode: 'tail' },
      ],
      edges: [{ from: 'b', to: 'c', condition: 'always' }],
    })
  );

  const pulseEvents = [
    toolEvent({ tool: 'read_file', path: 'src/a.js' }),
    toolEvent({ tool: 'apply_diff', path: 'src/a.js', diff: '@@\n-old\n+new' }),
    toolEvent({ tool: 'execute_command', command: 'npm test' }),
    { message: '{"tokensIn":100,"tokensOut":20,"cost":0.5}' },
    { message: '{"tokensIn":100,"tokensOut":20,"cost":0.5}' },
    { message: '{"tokensIn":250,"tokensOut":50,"cost":1.25}' },
    { message: '{bad' },
  ];
  const stageStats = record(summary, 'pulseFlowStats-compute', () =>
    pulseFlowStats.computeStageStats(pulseEvents)
  );
  record(summary, 'pulseFlowStats-tokenTotals', () =>
    pulseFlowStats.flowTokenTotals({ rca: stageStats, qa: null, coder: { tokensIn: 1 } })
  );
  record(summary, 'pulseFlowStats-contextPeak', () =>
    pulseFlowStats.flowContextPeak({ rca: stageStats, qa: { peakContext: 3000 } }, 10000)
  );
  [
    [null, null],
    ['2026-06-18T00:00:00Z', '2026-06-18T00:00:38Z'],
    ['2026-06-18T00:00:00Z', '2026-06-18T00:01:09Z'],
    ['2026-06-18T00:00:00Z', '2026-06-18T01:04:00Z'],
  ].forEach(([start, end], index) => {
    record(summary, `pulseFlowStats-duration-${index}`, () =>
      pulseFlowStats.formatDuration(start, end, new Date('2026-06-18T00:00:10Z').getTime())
    );
  });
  record(summary, 'pulseFlowStats-evidenceRefs', () =>
    pulseFlowStats.rcaEvidenceRefs('See src/app.js:12 and docs/readme.md and src/app.js:12')
  );

  const stageCases = [
    [{ event_type: 'code_index.timeout' }, { event_type: 'context.ready' }],
    [{ event_type: 'llm.failed' }, { event_type: 'github.rca_comment_failed' }],
    [{ event_type: 'review.comments_mapped' }, { event_type: 'github.review_stale' }],
  ];
  stageCases.forEach((events, index) => {
    record(summary, `pulseRunStages-rca-${index}`, () =>
      pulseRunStages.deriveRcaStages(events, { status: index === 1 ? 'failed' : 'running' }, {
        root_cause: index === 0 ? 'root' : '',
      })
    );
    record(summary, `pulseRunStages-review-${index}`, () =>
      pulseRunStages.derivePrReviewStages(events, { status: index === 2 ? 'completed' : 'queued' }, {
        findings: { comments: index === 2 ? [{ body: 'finding' }] : [] },
        posted_at: index === 2 ? '2026-06-18T00:00:00Z' : '',
      })
    );
  });

  record(summary, 'pulseTrends-sparkline', () =>
    pulseTrends.deriveSparkline(
      [{ created_at: daysAgo(0) }, { created_at: daysAgo(2) }, { created_at: daysAgo(9) }, {}],
      { days: 7 }
    )
  );
  const memoryDoc = [
    '## RCA',
    '- old root',
    '## Coder',
    'Implemented patch',
    '## RCA',
    '- newer root',
    '## Data — Contract',
    'Rows are stable',
  ].join('\n');
  record(summary, 'pulseMemory-extractLastSection', () =>
    pulseFlowMemory.extractLastSection(memoryDoc, '## RCA')
  );
  record(summary, 'pulseMemory-parseFlowMemory', () => pulseFlowMemory.parseFlowMemory(memoryDoc));
  record(summary, 'pulseMemory-sectionHeadline', () =>
    pulseFlowMemory.sectionHeadline('\n- first useful line\nsecond', 10)
  );
  record(summary, 'pulseMemory-sectionHeadline-empty', () => pulseFlowMemory.sectionHeadline(''));
}

function exerciseDashboardWizardAndFlowHelpers(summary) {
  [
    null,
    '',
    'open_ai',
    'azure-openai',
  ].forEach((provider, index) => {
    record(summary, `dashboard-formatProvider-${index}`, () =>
      dashboardData.formatProviderLabel(provider)
    );
  });
  record(summary, 'dashboard-normalizeModelSections', () =>
    dashboardData.normalizeModelSections({
      open_ai: [
        { provider: 'open_ai', models: ['gpt-4', 'gpt-4', ''] },
        { models: ['fallback-model'] },
      ],
      bad: 'value',
    })
  );
  record(summary, 'dashboard-normalizeToolCategories', () =>
    dashboardData.normalizeToolCategories({
      browser_tools: [{ name: 'web_search', description: 'Search' }, { name: '' }],
      bad: null,
      empty: [],
    })
  );
  record(summary, 'dashboard-normalizeDatabaseOptions', () =>
    dashboardData.normalizeDatabaseOptions([
      { id: '', name: 'Knowledge', collections: ['a'] },
      { id: 'db2', name: '  ' },
      null,
    ])
  );
  record(summary, 'dashboard-createConversationId', () => dashboardData.createConversationId());

  const invalidAgent = {
    name: 'A',
    description: '',
    systemPrompt: '',
    llmProvider: '',
    llmModel: '',
    temperature: 2,
    quickPrompts: [{ label: 'Ask', prompt: '' }],
  };
  const validAgent = {
    name: 'Coverage Agent',
    description: 'Covers branches',
    systemPrompt: 'Be useful',
    llmProvider: 'openai',
    llmModel: 'gpt-test',
    temperature: '0.3',
    vectorSearchEnabled: true,
    isRag: true,
    category: 'support',
    useCase: 'triage',
    quickPrompts: [{ label: 'Summarize', prompt: 'Summarize this' }],
  };
  const wizardState = {
    ...agentWizard.initialWizardState,
    'agent-details': validAgent,
    tools: {
      categoryConfigurations: {
        browser: { selectedToolIds: ['search', 'fetch', 'search'] },
        empty: { selectedToolIds: [] },
      },
    },
    vector: {
      vectorDbIds: ['db1'],
      collectionIds: ['c1'],
    },
    configurations: {
      goal: 'Resolve tickets',
      handoff: 'Escalate clearly',
      escalationContact: 'ops@example.test',
    },
  };
  record(summary, 'agentWizard-uniqueStrings', () =>
    agentWizard.uniqueStrings([' a ', 'a', '', null, 'b'])
  );
  record(summary, 'agentWizard-validateGeneral-invalid', () =>
    agentWizard.validateGeneral(invalidAgent)
  );
  record(summary, 'agentWizard-validateGeneral-valid', () => agentWizard.validateGeneral(validAgent));
  record(summary, 'agentWizard-validateVector-empty', () =>
    agentWizard.validateVectorDatabase({ vectorDbIds: [] })
  );
  record(summary, 'agentWizard-validateVector-present', () =>
    agentWizard.validateVectorDatabase({ vectorDbIds: ['db1'] })
  );
  record(summary, 'agentWizard-buildPayload', () => agentWizard.buildAgentPayload(wizardState));
  record(summary, 'agentWizard-buildUpdatePayload', () =>
    agentWizard.buildAgentUpdatePayload(wizardState)
  );
  record(summary, 'agentWizard-mapApiToWizardState', () =>
    agentWizard.mapApiToWizardState({
      name: 'Existing',
      provider: 'anthropic',
      model: 'claude',
      database_id: 'db-legacy',
      config: {
        system_prompt: 'Prompt',
        quick_prompts: [{ label: 'Q', prompt: 'P' }],
        allowed_tools: ['search'],
        mcp_tools_enabled: false,
      },
      vectordb_collections: ['c1'],
    })
  );
  record(summary, 'agentWizard-reducer-update', () =>
    agentWizard.wizardReducer(agentWizard.initialWizardState, {
      type: 'UPDATE_FIELD',
      payload: { stepId: 'agent-details', field: 'name', value: 'Next' },
    })
  );
  record(summary, 'agentWizard-reducer-initial', () =>
    agentWizard.wizardReducer(agentWizard.initialWizardState, {
      type: 'SET_INITIAL_DATA',
      payload: { parameters: { notifyTeam: false } },
    })
  );
  record(summary, 'agentWizard-reducer-reset', () =>
    agentWizard.wizardReducer(wizardState, { type: 'RESET' })
  );
  record(summary, 'agentWizard-reducer-default', () =>
    agentWizard.wizardReducer(wizardState, { type: 'UNKNOWN' })
  );

  [
    { event_type: 'user_prompt' },
    { metadata: { role: 'user' } },
    { metadata: { messageType: 'user_prompt' } },
    { metadata: { is_user_prompt: true } },
    { event_type: 'assistant_message' },
  ].forEach((entry, index) => {
    record(summary, `flowUtil-userPrompt-${index}`, () =>
      flowUtil.isExecutionConversationUserPrompt(entry)
    );
  });
  [
    { status: { current_node: 'from-status' }, eventType: 'node_started', nodeId: 'node-1' },
    { status: {}, eventType: 'input_required', nodeId: 'node-2' },
    { status: {}, eventType: 'node_completed', nodeId: 'node-3', existingCurrentNode: 'old' },
  ].forEach((payload, index) => {
    record(summary, `flowUtil-currentNode-${index}`, () =>
      flowUtil.resolveCurrentFlowNode(payload)
    );
  });
  ['node_started', 'node_completed', 'node_failed', 'node_error', 'other'].forEach(
    (eventType, index) => {
      record(summary, `flowUtil-nodeStatus-${index}`, () =>
        flowUtil.mapFlowNodeStatusFromEventType(eventType, index === 4 ? 'Waiting' : '')
      );
    }
  );
  record(summary, 'flowUtil-streamUrl-version', () =>
    flowUtil.buildFlowExecuteStreamUrl('flow 1', 'v 2')
  );
  record(summary, 'flowUtil-streamUrl-no-version', () =>
    flowUtil.buildFlowExecuteStreamUrl('flow-1', null)
  );
  record(summary, 'flowUtil-generateUrl', () => flowUtil.buildGenerateFlowDynamicUrl());
  [
    { event: { event_type: 'node_started' } },
    { event: { type: 'fallback' } },
    { event_type: 'outer' },
    { type: 'outer-type' },
  ].forEach((event, index) => {
    record(summary, `flowUtil-eventType-${index}`, () => flowUtil.resolveFlowEventType(event));
  });
  record(summary, 'flowUtil-awaitingApproval-full', () =>
    flowUtil.buildAwaitingApprovalState({
      parsedEvent: {
        node_id: 'node-input',
        node_type: 'human_approval',
        node_name: 'Approval',
      },
      executionId: 'exec-1',
      inputRequest: {
        prompt: 'Approve?',
        input_type: 'select',
        custom_fields: [{ name: 'reason' }],
        default_value: 'yes',
        options: ['yes', 'no'],
      },
    })
  );
  [
    { event: { type: 'message' } },
    { event: { type: 'error', error: { code: 'PROMPT_INJECTION_DETECTED', retryable: true } } },
    { status: { flow_status: 'failed' }, message: { content: 'failed from message' } },
    { message: { metadata: { error_code: 'FLOW_CREATION_ESCALATED' } } },
    { event: { type: 'error', error: { message: 'custom failure' } } },
  ].forEach((event, index) => {
    record(summary, `flowUtil-generationError-${index}`, () =>
      flowUtil.getFlowGenerationErrorDetails(event)
    );
  });
}

function exerciseOauthAndBrowserSafeHelpers(summary) {
  [
    'vscode://extension/callback',
    'https://example.test/callback',
    '',
  ].forEach((candidate, index) => {
    record(summary, `oauth-isVscode-${index}`, () => oauth.isVscodeRedirect(candidate));
  });
  record(summary, 'oauth-getVscodeCallbackUri', () => oauth.getVscodeCallbackUri());
  [
    '?redirect_uri=vscode%3A%2F%2Fext%2Fcallback',
    '?redirectUri=https%3A%2F%2Fevil.test%2Fcb',
    '?return_uri=vscode://plain/callback',
    '?state=%E0%A4%A',
    '',
  ].forEach((search, index) => {
    record(summary, `oauth-extractRedirect-${index}`, () =>
      oauth.extractRedirectUriFromSearch(search)
    );
  });
  [
    ['vscode://ext/callback', 'tok'],
    ['vscode://ext/callback?existing=1', 'tok'],
    ['https://evil.test/callback', 'tok'],
    ['not a url', 'tok'],
    ['vscode://ext/callback', ''],
  ].forEach(([baseUri, token], index) => {
    record(summary, `oauth-buildVscodeCallback-${index}`, () =>
      oauth.buildVscodeCallbackUrl(baseUri, token)
    );
  });
  [
    'http://localhost:5173/sso/callback',
    'https://evil.test/sso/callback',
    'ftp://localhost:5173/sso/callback',
    'not a url',
    '',
  ].forEach((uri, index) => {
    record(summary, `oauth-isAllowedExternal-${index}`, () =>
      oauth.isAllowedExternalRedirect(uri)
    );
    record(summary, `oauth-buildExternal-${index}`, () =>
      oauth.buildExternalCallbackUrl(uri, 'token-1')
    );
  });
}

export async function exerciseUtilityBranchCoverage() {
  const summary = stats();
  exercisePulseTimeline(summary);
  exerciseFlowStreamDisplay(summary);
  await exerciseChunkRecovery(summary);
  exerciseSseAndFlowBuilder(summary);
  exerciseNormalizers(summary);
  await exerciseGenericUtilityModules(summary);
  exerciseDocumentAndPayloadUtilities(summary);
  exercisePulsePureModules(summary);
  exerciseDashboardWizardAndFlowHelpers(summary);
  exerciseOauthAndBrowserSafeHelpers(summary);
  return summary;
}
