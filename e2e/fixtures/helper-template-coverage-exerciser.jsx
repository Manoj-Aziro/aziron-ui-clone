/* global Blob, DataTransfer, Event, File, FormData, HTMLAnchorElement, HTMLInputElement, HTMLTextAreaElement, MouseEvent, PointerEvent, ResizeObserver, Response, URL, document, localStorage, navigator, window */

import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { pdf } from '@react-pdf/renderer';

import { setApiClientStore } from '/src/lib/apiClient.js';
import {
  getActiveConversationLabel,
  normalizeConversationMessages,
  processConversationHistory,
} from '/src/utils/conversation-util.js';
import {
  downloadConversation,
  downloadHistoryConversation,
  downloadMsgPair,
  groupIntoMsgPairs,
} from '/src/utils/conversation-download-util.js';
import { downloadDocx } from '/src/utils/download-util.js';
import PulseMessenger, {
  destroyPulseMessenger,
  getPulseMessenger,
  MESSAGE_TYPES,
} from '/src/services/pulseMessenger.js';
import { ConversationPdfTemplate } from '/src/templates/conversation/ConversationPdfTemplate.jsx';
import professionalDlTemplate, {
  convertDataToDocxParagraphs,
  convertSectionToDocx,
} from '/src/templates/resume/download/docx/professionalDlTemplate.js';
import {
  PRECHECK_STATES,
  useMarketplacePrecheck,
} from '/src/hooks/useMarketplacePrecheck.js';
import { CreateVectorDatabaseDialog } from '/src/components/vectordb/CreateVectorDatabaseDialog.jsx';

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const tinyPngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitFor(predicate, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await wait(20);
  }
  throw new Error('Timed out waiting for helper-template coverage condition.');
}

function pngBytes() {
  const binary = window.atob(tinyPngBase64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function fakeStore() {
  const authState = {
    token: 'e2e-helper-template-coverage-token',
    refreshToken: null,
    expiresAt: futureExpiry,
    user: {
      id: 'coverage-user',
      email: 'coverage@example.com',
      role: 'admin',
      super_user: true,
      groups: ['admin', 'az_pulse_admin', 'az_ta_admin'],
    },
  };

  return {
    dispatch: (action) => action,
    getState: () => ({
      auth: authState,
    }),
    subscribe: () => () => {},
  };
}

function installBrowserMocks() {
  const downloads = [];

  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'e2e-helper-template-coverage-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: fakeStore().getState().auth.user,
    })
  );

  setApiClientStore(fakeStore());

  window.scrollTo = window.scrollTo || (() => {});
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || (() => {});
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || (() => {});

  if (!window.PointerEvent) {
    window.PointerEvent = MouseEvent;
  }

  if (!window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {}, readText: async () => '' },
    });
  }

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input?.url || input || '');
    if (url.startsWith('data:image') || url.includes('aziroSymbol') || url.endsWith('.png')) {
      return new Response(pngBytes(), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    }
    return originalFetch(input, init);
  };

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  const nativeRevokeObjectURL = window.URL.revokeObjectURL?.bind(window.URL);

  window.URL.createObjectURL = (blob) => {
    const url =
      typeof nativeCreateObjectURL === 'function'
        ? nativeCreateObjectURL(blob)
        : `blob:helper-template-coverage-${downloads.length + 1}`;
    downloads.push({
      fileName: null,
      size: blob?.size || 0,
      type: blob?.type || '',
      url,
    });
    return url;
  };
  window.URL.revokeObjectURL = (url) => {
    downloads.push({ revoked: url });
    if (typeof nativeRevokeObjectURL === 'function') {
      nativeRevokeObjectURL(url);
    }
  };

  HTMLAnchorElement.prototype.click = function clickDownloadLink() {
    const latest = downloads.findLast?.((entry) => entry.url) || downloads[downloads.length - 1];
    if (latest) {
      latest.fileName = this.download || '';
      latest.href = this.href || '';
    }
  };

  window.__helperTemplateDownloads = downloads;
}

const sampleConversationData = {
  id: 'conversation-1',
  messages: [
    {
      id: 'assistant-late',
      role: 'assistant',
      content: ['Late answer part one', { nested: true }],
      sequence: 8,
      created_at: '2026-06-18T00:00:08.000Z',
      metadata: { model: 'gpt-coverage' },
    },
    {
      id: 'user-1',
      role: 'user',
      message: 'Please check {{account_id}} and summarize.',
      sequence: 1,
      created_at: '2026-06-18T00:00:01.000Z',
    },
    {
      id: 'user-duplicate',
      role: 'user',
      message: 'Please check {{account_id}} and summarize.',
      sequence: 2,
      created_at: '2026-06-18T00:00:02.000Z',
    },
    {
      id: 'thinking-1',
      role: 'assistant',
      content: '```json\n{"reasoning":"Inspect the account and call the tool."}\n```',
      sequence: 3,
      created_at: '2026-06-18T00:00:03.000Z',
      metadata: { eventType: 'thinking', timestamp: '2026-06-18T00:00:03.000Z' },
    },
    {
      id: 'tool-1',
      role: 'tool',
      content: '{"result":{"account":"A-100","status":"active"}}',
      sequence: 4,
      created_at: '2026-06-18T00:00:04.000Z',
      metadata: { tool_name: 'account_lookup', timestamp: '2026-06-18T00:00:04.000Z' },
    },
    {
      id: 'tool-2',
      role: 'tool',
      content: 'plain text fallback from the same tool',
      sequence: 5,
      created_at: '2026-06-18T00:00:05.000Z',
      metadata: { tool_name: 'account_lookup', timestamp: '2026-06-18T00:00:05.000Z' },
    },
    {
      id: 'final-1',
      role: 'assistant',
      content: 'The account is active.',
      sequence: 6,
      created_at: '2026-06-18T00:00:06.000Z',
      metadata: { event_type: 'final_response' },
    },
    {
      id: 'internal-continuation',
      role: 'user',
      message: 'continue',
      sequence: 7,
      created_at: '2026-06-18T00:00:07.000Z',
      metadata: { continuation_request: true },
    },
  ],
};

const documentPreviewPayload = {
  metadata: {
    viewType: 'preview',
    title: 'Coverage Resume',
    type: 'resume',
    template: 'professional',
  },
  sections: [],
};

const downloadMessages = [
  {
    id: 'download-user-1',
    sender: 'user',
    data: 'Create a **brief** report with a verylongtoken'.padEnd(140, 'x'),
  },
  {
    id: 'download-thinking',
    sender: 'agent',
    data: 'Thinking through _the report_ without extra syntax.',
    metadata: { eventType: 'thinking' },
  },
  {
    id: 'download-start',
    sender: 'agent',
    data: 'Tool started',
    metadata: { eventType: 'tool_execution_start', tool_name: 'reporter' },
  },
  {
    id: 'download-tool',
    role: 'tool',
    data: '```json\n{"rows":[{"name":"alpha","value":1}]}\n```',
    metadata: { tool_name: 'reporter' },
  },
  {
    id: 'download-reasoning-group',
    eventType: 'REASONING',
    eventGroupSteps: [{ content: 'Grouped reasoning with `inline code`.' }],
  },
  {
    id: 'download-tool-group',
    eventType: 'TOOL_CALL',
    eventGroupSteps: [{ title: 'lookup executed', content: 'Grouped tool content.' }],
  },
  {
    id: 'download-flow',
    sender: 'agent',
    model: 'flow-notification',
    data: 'Flow **queued** successfully.',
  },
  {
    id: 'download-stream-progress',
    role: 'stream-event',
    data: 'Ignore this progress event.',
    metadata: { eventType: 'progress' },
  },
  {
    id: 'download-final',
    role: 'stream-event',
    content:
      '# Report\n\n| Metric | Value |\n|---|---|\n| Coverage | 80 |\n\n```js\nconst result = \"ok\";\n```\n\nPlain text with \u001b[31mcontrol\u001b[0m chars.',
    metadata: { eventType: 'final_response' },
  },
  {
    id: 'download-document',
    sender: 'agent',
    data: `Generated document:\n\n\`\`\`json\n${JSON.stringify(documentPreviewPayload)}\n\`\`\``,
  },
  {
    id: 'download-user-2',
    role: 'user',
    content: 'Second user message.',
  },
  {
    id: 'download-agent-2',
    role: 'assistant',
    content: 'Second assistant response with [a link](https://example.com).',
  },
];

const resumeDocumentData = {
  metadata: {
    title: 'Coverage Resume',
    filename: 'coverage-resume.json',
    author: 'Coverage Candidate',
  },
  sections: [
    {
      id: 'personal-info',
      type: 'keyValue',
      title: 'Personal Info',
      visible: true,
      data: {
        Name: 'Coverage Candidate',
        Email: 'coverage@example.com',
        Phone: '+1 555 0100',
        LinkedIn: 'linkedin.com/in/coverage',
        Location: 'Remote',
      },
    },
    {
      id: 'summary',
      type: 'paragraph',
      title: 'Summary',
      visible: true,
      data: 'Senior engineer focused on deterministic coverage and reliable automation.',
    },
    {
      id: 'experience',
      type: 'timeline',
      title: 'Experience',
      visible: true,
      data: [
        {
          title: 'Principal Engineer',
          organization: 'Aziron',
          startDate: '2024',
          endDate: '2026',
          description: 'Led coverage instrumentation and testing systems.',
          highlights: ['Raised statement coverage', 'Stabilized browser harnesses'],
        },
        {
          title: 'Staff Engineer',
          organization: '',
          startDate: '2021',
          endDate: '',
          description: 'Built product infrastructure.',
          highlights: [],
        },
      ],
    },
    {
      id: 'skills',
      type: 'tags',
      title: 'Skills',
      visible: true,
      data: [
        { title: 'Languages', highlights: ['JavaScript', 'Python'] },
        { highlights: ['Playwright', 'Istanbul'] },
      ],
    },
    {
      id: 'certifications',
      type: 'list',
      title: 'Certifications',
      visible: true,
      data: [
        { name: 'Testing Specialist', issuer: 'Coverage Board', date: '2026' },
        'Automation Guild',
      ],
    },
    {
      id: 'projects',
      type: 'cards',
      title: 'Projects',
      visible: true,
      data: [
        {
          title: 'Coverage Console',
          description: 'A deterministic browser coverage runner.',
          tags: ['testing', 'browser'],
          metadata: { role: 'lead', status: 'active' },
        },
      ],
    },
    {
      id: 'hidden',
      type: 'paragraph',
      title: 'Hidden',
      visible: false,
      data: 'This should be skipped.',
    },
    {
      id: 'unsupported',
      type: 'matrix',
      title: 'Unsupported',
      visible: true,
      data: [['a', 'b']],
    },
  ],
};

function exerciseConversationUtilities() {
  const normalizedMessages = normalizeConversationMessages(sampleConversationData);
  const invalidMessages = normalizeConversationMessages(null);
  const knownLabel = getActiveConversationLabel('conversation-1', [
    { id: 'conversation-1', text: 'Known conversation' },
  ]);
  const fallbackLabel = getActiveConversationLabel('abcdef123456', []);
  const emptyLabel = getActiveConversationLabel('', []);
  const processedHistory = processConversationHistory(
    [
      {
        id: 'older',
        agent_id: 7,
        user_id: 'user-1',
        title: 'Older',
        updated_at: '2026-06-16T00:00:00.000Z',
      },
      {
        id: 'newer',
        agent_id: '7',
        user_id: 'user-1',
        title: '',
        created_at: '2026-06-18T00:00:00.000Z',
      },
      {
        id: 'other-agent',
        agent_id: '8',
        user_id: 'user-1',
        title: 'Other',
        updated_at: '2026-06-19T00:00:00.000Z',
      },
    ],
    7,
    'user-1',
    5
  );

  return {
    normalizedMessages: normalizedMessages.length,
    invalidMessages: invalidMessages.length,
    knownLabel,
    fallbackLabel,
    emptyLabel,
    processedHistory: processedHistory.length,
    firstHistoryText: processedHistory[0]?.text || '',
  };
}

async function exerciseConversationDownloads() {
  const pairs = groupIntoMsgPairs(downloadMessages);
  const emptyPairs = groupIntoMsgPairs([]);
  const invalidPairs = groupIntoMsgPairs(null);

  await downloadConversation(downloadMessages, '', 'Coverage Agent');
  await downloadMsgPair({ id: 'download-final' }, downloadMessages, 'Pair Title', 'Coverage Agent');
  await downloadMsgPair({ id: 'missing-message' }, downloadMessages, 'Missing', 'Coverage Agent');
  await downloadMsgPair({ id: 'download-final' }, [], 'Empty', 'Coverage Agent');
  await downloadHistoryConversation({
    id: 'conversation-1',
    title: 'History Title',
    text: 'History Text',
    agent_id: 'agent-1',
  });
  await downloadHistoryConversation(null);

  return {
    pairs: pairs.length,
    emptyPairs: emptyPairs.length,
    invalidPairs: invalidPairs.length,
  };
}

async function exercisePdfTemplate() {
  const pairs = groupIntoMsgPairs(downloadMessages);
  const fullBlob = await pdf(
    <ConversationPdfTemplate
      conversation={pairs}
      title="Coverage Conversation"
      agentName="Coverage Agent"
      downloadDate="June 18, 2026"
    />
  ).toBlob();
  const emptyBlob = await pdf(
    <ConversationPdfTemplate
      conversation={null}
      title=""
      agentName=""
      downloadDate="June 18, 2026"
    />
  ).toBlob();

  return {
    blobs: [fullBlob, emptyBlob].filter((blob) => blob instanceof Blob).length,
    fullSize: fullBlob.size,
    emptySize: emptyBlob.size,
  };
}

async function exerciseDocxTemplate() {
  const emptyParagraphs = convertDataToDocxParagraphs(null);
  const paragraphs = convertDataToDocxParagraphs(resumeDocumentData);
  const simpleTags = convertSectionToDocx({
    id: 'simple-tags',
    type: 'tags',
    data: ['React', 'Playwright', 'Istanbul'],
  });
  const noDataKeyValue = convertSectionToDocx({ id: 'empty-key-value', type: 'keyValue', data: null });
  const unsupported = convertSectionToDocx({ id: 'bad', type: 'unknown', data: 'n/a' });
  const doc = await professionalDlTemplate({ documentData: resumeDocumentData });
  await downloadDocx(resumeDocumentData, 'resume', 'professional', 'coverage-resume.json');
  await downloadDocx(null, 'resume', 'professional', 'missing.json');
  await downloadDocx(resumeDocumentData, 'missing', 'professional', 'missing.json');

  return {
    emptyParagraphs: emptyParagraphs.length,
    paragraphs: paragraphs.length,
    simpleTags: simpleTags.length,
    noDataKeyValue: noDataKeyValue.length,
    unsupported: unsupported.length,
    hasDocument: Boolean(doc),
  };
}

function emitMessage(source, origin, data) {
  window.dispatchEvent(
    new MessageEvent('message', {
      source,
      origin,
      data,
    })
  );
}

async function expectRejected(promise) {
  try {
    await promise;
    return false;
  } catch {
    return true;
  }
}

async function exercisePulseMessenger() {
  destroyPulseMessenger();
  const invalid = new PulseMessenger();
  let invalidInit = false;
  let blockedOrigin = false;

  try {
    invalid.init(null);
  } catch {
    invalidInit = true;
  }

  const iframe = document.createElement('iframe');
  document.body.appendChild(iframe);

  try {
    invalid.init(iframe, 'not a url');
  } catch {
    invalidInit = invalidInit && true;
  }

  try {
    invalid.init(iframe, 'https://not-allowed.example.test');
  } catch {
    blockedOrigin = true;
  }

  const messenger = new PulseMessenger();
  messenger.handleMessage(new MessageEvent('message', { data: { type: MESSAGE_TYPES.FILE_OPENED } }));
  messenger.init(iframe, window.location.origin);
  messenger.init(iframe, window.location.origin);

  const events = [];
  const unsubscribe = messenger.on(MESSAGE_TYPES.FILE_OPENED, (payload) => {
    events.push(payload);
  });
  messenger.on(MESSAGE_TYPES.FILE_OPENED, () => {
    throw new Error('Listener coverage failure.');
  });

  emitMessage(window, messenger.targetOrigin, {
    type: MESSAGE_TYPES.FILE_OPENED,
    payload: { ignored: true },
  });
  emitMessage(iframe.contentWindow, 'https://blocked.example.test', {
    type: MESSAGE_TYPES.FILE_OPENED,
    payload: { ignored: true },
  });
  emitMessage(iframe.contentWindow, messenger.targetOrigin, {});
  emitMessage(iframe.contentWindow, messenger.targetOrigin, {
    type: MESSAGE_TYPES.FILE_OPENED,
    payload: { path: '/workspace/src/App.jsx' },
  });
  unsubscribe();
  messenger.off(MESSAGE_TYPES.FILE_OPENED);

  const openPromise = messenger.openFile('/workspace/src/App.jsx');
  let requestId = Array.from(messenger.pendingRequests.keys()).at(-1);
  emitMessage(iframe.contentWindow, messenger.targetOrigin, {
    type: MESSAGE_TYPES.RESPONSE,
    requestId,
    payload: { result: 'opened' },
  });
  const opened = await openPromise;

  const commandPromise = messenger.executeCommand('coverage.command', { ok: true });
  requestId = Array.from(messenger.pendingRequests.keys()).at(-1);
  emitMessage(iframe.contentWindow, messenger.targetOrigin, {
    type: MESSAGE_TYPES.RESPONSE,
    requestId,
    payload: { error: 'Command failed.' },
  });
  const commandRejected = await expectRejected(commandPromise);

  const activeFilePromise = messenger.getActiveFile();
  requestId = Array.from(messenger.pendingRequests.keys()).at(-1);
  emitMessage(iframe.contentWindow, messenger.targetOrigin, {
    type: MESSAGE_TYPES.RESPONSE,
    requestId,
    payload: { result: '/workspace/src/index.jsx' },
  });
  const activeFile = await activeFilePromise;

  const timeoutRejected = await expectRejected(messenger.runTerminalCommand('npm test', 5));
  const destroyPromise = messenger.sendCommand(MESSAGE_TYPES.GET_ACTIVE_FILE, {}, 5000);
  messenger.destroy();
  const destroyRejected = await expectRejected(destroyPromise);

  const singleton = getPulseMessenger();
  const sameSingleton = singleton === getPulseMessenger();
  destroyPulseMessenger();
  destroyPulseMessenger();
  iframe.remove();

  return {
    invalidInit,
    blockedOrigin,
    events: events.length,
    opened,
    commandRejected,
    activeFile,
    timeoutRejected,
    destroyRejected,
    sameSingleton,
  };
}

function MarketplacePrecheckProbe({ config }) {
  const result = useMarketplacePrecheck(config);

  useEffect(() => {
    window.__helperTemplateMarketplace = {
      uiState: result.uiState,
      canContinue: result.canContinue,
      showSaveVariables: result.showSaveVariables,
      blockedChecks: result.blockedChecks.length,
      failedChecks: result.failedChecks.length,
      variableChecks: result.variableChecks.map((check) => ({
        code: check.code,
        variableKey: check.metadata?.variable_key || '',
      })),
      toolCapabilityChecks: result.toolCapabilityChecks.length,
      variableValues: result.variableValues,
      variableRowStatus: result.variableRowStatus,
      precheckError: result.precheckError,
      actions: {
        updateVariableValue: result.updateVariableValue,
        saveVariables: result.saveVariables,
        rerunPrecheck: result.rerunPrecheck,
        markContinueClicked: result.markContinueClicked,
      },
    };
  });

  return <div data-testid="marketplace-precheck-state">{result.uiState}</div>;
}

async function runMarketplaceProbe(config, callback) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  window.__helperTemplateMarketplace = null;

  root.render(<MarketplacePrecheckProbe config={config} />);
  await callback();

  root.unmount();
  host.remove();
}

async function exerciseMarketplacePrecheck() {
  await runMarketplaceProbe(
    {
      open: true,
      assetId: 'agent-1',
      action: 'fork',
      message: '  Please fork this asset.  ',
      assetType: 'agent',
    },
    async () => {
      await waitFor(
        () => window.__helperTemplateMarketplace?.uiState === PRECHECK_STATES.PRECHECK_BLOCKED
      );
      window.__helperTemplateMarketplace.actions.markContinueClicked();
      await window.__helperTemplateMarketplace.actions.saveVariables('OPENAI_API_KEY');
      await waitFor(
        () =>
          window.__helperTemplateMarketplace?.uiState ===
          PRECHECK_STATES.VARIABLE_SAVE_PARTIAL_ERROR
      );
      window.__helperTemplateMarketplace.actions.updateVariableValue('OPENAI_API_KEY', 'sk-test');
      window.__helperTemplateMarketplace.actions.updateVariableValue('FAILING_SECRET', 'bad-secret');
      await waitFor(
        () => window.__helperTemplateMarketplace?.variableValues?.OPENAI_API_KEY === 'sk-test'
      );
      await window.__helperTemplateMarketplace.actions.saveVariables();
      await waitFor(
        () =>
          window.__helperTemplateMarketplace?.variableRowStatus?.OPENAI_API_KEY?.status ===
            'success' &&
          window.__helperTemplateMarketplace?.variableRowStatus?.FAILING_SECRET?.status === 'error'
      );
      await window.__helperTemplateMarketplace.actions.rerunPrecheck();
      await waitFor(
        () => window.__helperTemplateMarketplace?.uiState === PRECHECK_STATES.PRECHECK_BLOCKED
      );
    }
  );

  const agentSnapshot = { ...window.__helperTemplateMarketplace };

  await runMarketplaceProbe(
    {
      open: true,
      assetId: 'flow-1',
      action: 'execute',
      message: '',
      assetType: 'flow',
    },
    async () => {
      await waitFor(
        () =>
          window.__helperTemplateMarketplace?.uiState === PRECHECK_STATES.PRECHECK_PASSED &&
          window.__helperTemplateMarketplace?.canContinue === true
      );
      window.__helperTemplateMarketplace.actions.markContinueClicked();
    }
  );

  const flowSnapshot = { ...window.__helperTemplateMarketplace };

  await runMarketplaceProbe(
    {
      open: false,
      assetId: 'agent-1',
      action: 'fork',
      message: '',
      assetType: 'agent',
    },
    async () => {
      await waitFor(() => window.__helperTemplateMarketplace?.uiState === PRECHECK_STATES.IDLE);
    }
  );

  return {
    agentState: agentSnapshot.uiState,
    agentBlockedChecks: agentSnapshot.blockedChecks,
    agentFailedChecks: agentSnapshot.failedChecks,
    agentToolCapabilityChecks: agentSnapshot.toolCapabilityChecks,
    agentShowSaveVariables: agentSnapshot.showSaveVariables,
    savedOpenAiKey: agentSnapshot.variableRowStatus?.OPENAI_API_KEY?.status,
    failedSecret: agentSnapshot.variableRowStatus?.FAILING_SECRET?.status,
    flowState: flowSnapshot.uiState,
    flowCanContinue: flowSnapshot.canContinue,
  };
}

function VectorDatabaseProbe() {
  const [open, setOpen] = useState(true);
  return (
    <CreateVectorDatabaseDialog
      open={open}
      onOpenChange={(nextOpen) => {
        window.__helperTemplateVector = {
          ...(window.__helperTemplateVector || {}),
          open: nextOpen,
        };
        setOpen(nextOpen);
      }}
      onDatabaseCreated={(payload) => {
        window.__helperTemplateVector = {
          ...(window.__helperTemplateVector || {}),
          created: true,
          payload,
        };
      }}
    />
  );
}

function setNativeValue(element, value) {
  const proto =
    element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function dispatchFiles(input, files) {
  let fileList = files;

  if (typeof DataTransfer !== 'undefined') {
    const data = new DataTransfer();
    files.forEach((file) => data.items.add(file));
    fileList = data.files;
  }

  Object.defineProperty(input, 'files', {
    configurable: true,
    value: fileList,
  });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function exerciseVectorDialog() {
  const originalRandom = Math.random;
  Math.random = () => 0.23456789;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  window.__helperTemplateVector = { created: false, open: true };

  try {
    root.render(<VectorDatabaseProbe />);
    await waitFor(() => document.querySelector('[data-testid="create-db-submit"]'));

    document.querySelector('[data-testid="create-db-submit"]').click();
    await waitFor(() => document.body.textContent.includes('Database name is required.'));

    setNativeValue(document.querySelector('#vector-db-name'), 'Support Knowledge Base');
    setNativeValue(
      document.querySelector('#vector-db-description'),
      'Deterministic documents for helper template coverage.'
    );

    dispatchFiles(document.querySelector('#vector-db-files'), [
      new File(['{"bad":true}'], 'bad.json', { type: 'application/json' }),
    ]);
    await waitFor(() => document.body.textContent.includes('Invalid file type'));

    dispatchFiles(document.querySelector('#vector-db-files'), [
      new File(['coverage knowledge'], 'coverage.txt', { type: 'text/plain' }),
    ]);

    document.querySelector('[data-testid="create-db-submit"]').click();
    await waitFor(() => window.__helperTemplateVector?.created === true);

    return {
      created: window.__helperTemplateVector.created,
      open: window.__helperTemplateVector.open,
      collectionName: window.__helperTemplateVector.payload?.collectionName || '',
    };
  } finally {
    Math.random = originalRandom;
    root.unmount();
    host.remove();
  }
}

export async function exerciseHelperTemplateCoverage() {
  installBrowserMocks();

  const conversation = exerciseConversationUtilities();
  const downloadsBefore = window.__helperTemplateDownloads.length;
  const downloadGroups = await exerciseConversationDownloads();
  const pdfSummary = await exercisePdfTemplate();
  const docxSummary = await exerciseDocxTemplate();
  const pulse = await exercisePulseMessenger();
  const marketplace = await exerciseMarketplacePrecheck();
  const vector = await exerciseVectorDialog();
  const downloads = window.__helperTemplateDownloads.filter((entry) => entry.fileName);

  return {
    conversation,
    downloadGroups,
    downloads: {
      before: downloadsBefore,
      count: downloads.length,
      files: downloads.map((entry) => entry.fileName),
    },
    pdf: pdfSummary,
    docx: docxSummary,
    pulse,
    marketplace,
    vector,
  };
}
