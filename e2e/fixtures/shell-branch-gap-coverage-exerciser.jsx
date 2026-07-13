/* global Element, Event, File, FormData, HTMLAnchorElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, KeyboardEvent, MouseEvent, MutationObserver, ResizeObserver, Response, URL, document, localStorage, navigator, window */

import React, { useContext, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { Link, MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { LayoutDashboard, LifeBuoy, Settings, Sparkles } from 'lucide-react';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { AgentSidebarContext, useAgentSidebar } from '/src/components/app-layout/useAgentSidebar.jsx';
import AppBreadcrumbs from '/src/components/app-layout/Breadcrumbs.jsx';
import LanguageSelect from '/src/components/app-layout/LanguageSelect.jsx';
import ThemeControls from '/src/components/app-layout/ThemeControls.jsx';
import SidebarCollapseToggle from '/src/components/SidebarCollapseToggle.jsx';
import { NavMain } from '/src/components/nav-main.jsx';
import { TeamSwitcher } from '/src/components/team-switcher.jsx';
import { ResizableLayout } from '/src/layouts/resize-layout.jsx';
import { ResizableLayoutContext } from '/src/hooks/use-resizable-layout.js';
import VoiceOrb from '/src/components/voice/VoiceOrb.jsx';
import VoiceInputCenter from '/src/components/voice/VoiceInputCenter.jsx';
import VoiceOrbImp from '/src/components/voice/VoiceOrbImp.jsx';
import { VoiceMicButton } from '/src/components/voice/VoiceMicButton.jsx';
import { VoiceOverlay } from '/src/components/voice/VoiceOverlay.jsx';
import { VoiceSessionCompact } from '/src/components/voice/VoiceSessionCompact.jsx';
import { VoiceSettingsControl } from '/src/components/voice/VoiceSettingsControl.jsx';
import { VoiceSidePanel } from '/src/components/voice/VoiceSidePanel.jsx';
import { VS } from '/src/constants/voice-constants.js';
import VaultTable from '/src/components/vault/VaultTable.jsx';
import { CreateVaultDialog } from '/src/components/vault/CreateVaultDialog.jsx';
import JsonRenderer from '/src/components/chat/json-renderer/JsonRenderer.jsx';
import FallbackRenderer from '/src/components/chat/json-renderer/components/FallbackRenderer.jsx';
import {
  AccordionRenderer,
  MenuRenderer,
  TableRenderer,
  TabsRenderer,
  TimelineRenderer,
  TreeRenderer,
} from '/src/components/chat/json-renderer/components/supported/data-display.jsx';
import FileTypeThumbnail from '/src/components/agent/FileTypeThumbnail.jsx';
import { FilePreviewThumbnail } from '/src/components/agent/FilePreviewThumbnail.jsx';
import DocumentPreview from '/src/components/chat/DocumentPreview.jsx';
import ImagePreview from '/src/components/preview-renderers/ImagePreview.jsx';
import TextPreview from '/src/components/preview-renderers/TextPreview.jsx';
import CsvPreview from '/src/components/preview-renderers/CsvPreview.jsx';

const TARGET_MODULES = [
  'src/components/voice/VoiceOrb.jsx',
  'src/components/voice/VoiceOrbImp.jsx',
  'src/components/voice/VoiceMicButton.jsx',
  'src/components/voice/VoiceOverlay.jsx',
  'src/components/voice/VoiceSessionCompact.jsx',
  'src/components/voice/VoiceSettingsControl.jsx',
  'src/components/voice/VoiceSidePanel.jsx',
  'src/components/vault/VaultTable.jsx',
  'src/components/vault/CreateVaultDialog.jsx',
  'src/components/app-layout/Breadcrumbs.jsx',
  'src/components/app-layout/LanguageSelect.jsx',
  'src/components/app-layout/ThemeControls.jsx',
  'src/components/app-layout/useAgentSidebar.jsx',
  'src/components/SidebarCollapseToggle.jsx',
  'src/components/nav-main.jsx',
  'src/components/team-switcher.jsx',
  'src/layouts/resize-layout.jsx',
  'src/components/chat/json-renderer/JsonRenderer.jsx',
  'src/components/chat/json-renderer/components/FallbackRenderer.jsx',
  'src/components/chat/json-renderer/components/supported/data-display.jsx',
  'src/components/agent/FileTypeThumbnail.jsx',
  'src/components/agent/FilePreviewThumbnail.jsx',
  'src/components/chat/DocumentPreview.jsx',
  'src/components/preview-renderers/ImagePreview.jsx',
  'src/components/preview-renderers/TextPreview.jsx',
  'src/components/preview-renderers/CsvPreview.jsx',
];

const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const tinyPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=';
const noop = () => {};
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

function textOf(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim();
}

async function waitFor(predicate, timeoutMs = 6000, message = 'condition') {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if (predicate()) return true;
    } catch {
      // Poll until the DOM catches up.
    }
    await wait(30);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

function findButton(host, matcher) {
  return Array.from(host.querySelectorAll('button, [role="button"], [role="menuitem"]')).find(
    (button) =>
      typeof matcher === 'string'
        ? `${textOf(button)} ${button.getAttribute('aria-label') || ''}`
            .toLowerCase()
            .includes(matcher.toLowerCase())
        : matcher(button)
  );
}

function findByText(host, text, selector = '*') {
  const lower = text.toLowerCase();
  return Array.from(host.querySelectorAll(selector)).find((node) =>
    textOf(node).toLowerCase().includes(lower)
  );
}

async function click(element) {
  if (!element || element.disabled) return false;
  element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  element.click();
  await wait(90);
  return true;
}

async function hover(element) {
  if (!element) return false;
  element.dispatchEvent(
    new MouseEvent('mouseover', { bubbles: true, cancelable: true, relatedTarget: document.body })
  );
  element.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, cancelable: true }));
  await wait(90);
  return true;
}

function setValue(element, value) {
  if (!element) return false;
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function keydown(element, key) {
  (element || window).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
}

class Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    window.__shellBranchGapCoverageErrors.push(error?.message || String(error));
  }

  render() {
    if (this.state.error) {
      return <div data-shell-branch-gap-error>{String(this.state.error?.message || this.state.error)}</div>;
    }

    return this.props.children;
  }
}

function createStore(preloadedState = {}) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'shell-branch-gap-token',
        refreshToken: null,
        expiresAt: futureExpiry,
        loading: false,
        error: null,
        user: {
          id: 'shell-user',
          user_id: 'shell-user',
          email: 'shell@example.com',
          first_name: 'Shell',
          last_name: 'Coverage',
          role: 'admin',
          super_user: true,
          groups: ['admin', 'finance', 'pulse'],
        },
      },
      notifications: { notifications: [], unreadCount: 0, pendingActions: {} },
      kHub: { tableData: [], resourcesData: [], selectedHubs: [] },
      dashboardChat: { conversations: {}, conversationOrder: [], hydrated: true },
      agentChat: { chats: {} },
      flowChat: { chats: {} },
      canvas: {},
      canvasStudio: {},
      documentViewer: { isOpen: false, zoom: 100, currentPage: 1 },
      flowBuilder: {},
      ...preloadedState,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(store);
  return store;
}

function installBrowserMocks() {
  window.__shellBranchGapCoverageErrors = [];
  window.__shellCoverageClicks = [];
  localStorage.setItem(
    'aziron-auth',
    JSON.stringify({
      token: 'shell-branch-gap-token',
      refreshToken: null,
      expiresAt: futureExpiry,
      user: { id: 'shell-user', groups: ['admin'] },
    })
  );

  window.scrollTo = window.scrollTo || (() => {});
  window.open = (...args) => {
    window.__shellCoverageClicks.push(['open', ...args]);
    return null;
  };
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
  Element.prototype.setPointerCapture = Element.prototype.setPointerCapture || (() => {});
  Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture || (() => {});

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
    window.ResizeObserver = class CoverageResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (!window.IntersectionObserver) {
    window.IntersectionObserver = class CoverageIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  }

  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (value) => {
        window.__shellCoverageClipboard = value;
      },
      readText: async () => window.__shellCoverageClipboard || '',
    },
  });

  const nativeCreateObjectURL = window.URL.createObjectURL?.bind(window.URL);
  window.URL.createObjectURL = (blob) =>
    nativeCreateObjectURL?.(blob) || `blob:shell-branch-gap-${blob?.size || 0}`;
  window.URL.revokeObjectURL = window.URL.revokeObjectURL || (() => {});

  const nativeAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function coverageAnchorClick() {
    window.__shellCoverageClicks.push(['anchor', this.href, this.download]);
    if (this.href?.startsWith('blob:') || this.href?.startsWith('data:')) return undefined;
    return nativeAnchorClick.call(this);
  };

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = String(input?.url || input || '');
    if (url.startsWith('data:image')) {
      const binary = window.atob(tinyPng.split(',')[1]);
      return new Response(Uint8Array.from(binary, (char) => char.charCodeAt(0)), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    }
    return nativeFetch(input, init);
  };
}

function ShellAgentProvider({ children }) {
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [isAgentSidebarOpen, setIsAgentSidebarOpen] = useState(false);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const contextValue = useMemo(
    () => ({
      selectedAgent,
      isAgentSidebarOpen,
      selectAgent: (agent) => {
        setSelectedAgent(agent);
        setIsAgentSidebarOpen(Boolean(agent));
      },
      clearAgentSelection: () => {
        window.__shellCoverageAgentCleared = (window.__shellCoverageAgentCleared || 0) + 1;
        setSelectedAgent(null);
        setIsAgentSidebarOpen(false);
      },
      openCreateAgentDialog: () => {
        window.__shellCoverageCreateAgent = (window.__shellCoverageCreateAgent || 0) + 1;
      },
      rightSidebarContainerRef: { current: null },
      leftSidebarOpen,
      setLeftSidebarOpen,
    }),
    [isAgentSidebarOpen, leftSidebarOpen, selectedAgent]
  );

  return (
    <AgentSidebarContext.Provider value={contextValue}>{children}</AgentSidebarContext.Provider>
  );
}

function Providers({ children, store, route = '/', sidebarDefaultOpen = true, queryClient }) {
  const client = useMemo(
    () =>
      queryClient ||
      new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }),
    [queryClient]
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
            <TooltipProvider delayDuration={0}>
              <SidebarProvider defaultOpen={sidebarDefaultOpen}>
                <ShellAgentProvider>
                  <Boundary>{children}</Boundary>
                </ShellAgentProvider>
              </SidebarProvider>
            </TooltipProvider>
          </ThemeProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

async function mount(element, options = {}) {
  const host = document.createElement('section');
  host.dataset.shellBranchGapCoverage = options.name || 'shell-gap';
  host.style.cssText =
    'position:relative; width:1280px; min-height:720px; padding:16px; background:white; color:#111827;';
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = options.store || createStore();
  root.render(
    <Providers
      store={store}
      route={options.route}
      sidebarDefaultOpen={options.sidebarDefaultOpen}
      queryClient={options.queryClient}
    >
      {element}
    </Providers>
  );
  await wait(180);

  return {
    host,
    store,
    unmount: async () => {
      root.unmount();
      host.remove();
      await wait(60);
    },
  };
}

async function withMounted(element, options, callback) {
  const mounted = await mount(element, options);
  try {
    return await callback(mounted.host, mounted.store);
  } finally {
    await mounted.unmount();
  }
}

function VoiceHarness() {
  const [languageMode, setLanguageMode] = useState('english');
  const [suppressionProfile, setSuppressionProfile] = useState('aggressive');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        {['idle', 'connecting', 'listening', 'speaking', 'error', 'unknown'].map((state, index) => (
          <VoiceOrb key={state} state={state} size={42 + index * 2} />
        ))}
        {[VS.IDLE, VS.LISTENING, VS.SPEAKING, VS.SENDING, VS.ERROR].map((state) => (
          <VoiceInputCenter key={state} state={state} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <VoiceMicButton onClick={() => window.__shellCoverageVoiceMic = 'idle'} />
        <VoiceMicButton
          isActive
          isListening
          onClick={() => {
            window.__shellCoverageVoiceMic = 'listening';
          }}
        />
        <VoiceMicButton
          isActive
          isProcessing
          onClick={() => {
            window.__shellCoverageVoiceMic = 'processing';
          }}
        />
        <VoiceMicButton disabled onClick={() => {}} />
        <VoiceSettingsControl
          languageMode={languageMode}
          suppressionProfile={suppressionProfile}
          onLanguageModeChange={(value) => {
            window.__shellCoverageLanguageMode = value;
            setLanguageMode(value);
          }}
          onSuppressionProfileChange={(value) => {
            window.__shellCoverageSuppressionProfile = value;
            setSuppressionProfile(value);
          }}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <VoiceSidePanel
          isOpen
          isListening
          transcript="Confirmed transcript"
          interimTranscript="interim transcript"
          currentSentence="Reading a deterministic branch coverage response."
          toolActivity={['searching vaults', 'summarizing files']}
          onClose={() => {
            window.__shellCoverageVoiceClosed = true;
          }}
        />
        <VoiceSidePanel isOpen isSpeaking currentSentence="Speaking branch" onClose={noop} />
        <VoiceSidePanel isOpen={false} />
      </div>

      <div className="relative h-24 border">
        <VoiceOverlay isOpen isListening interimTranscript="overlay listens" />
        <VoiceOverlay isOpen isSpeaking transcript="overlay speaking" />
        <VoiceOverlay isOpen={false} />
      </div>

      <div className="space-y-2 rounded-xl bg-slate-900 p-4">
        <VoiceSessionCompact
          isConnecting
          noiseGateStatus="Noise gate calibrated"
          onEnd={() => {
            window.__shellCoverageVoiceEnded = 'connecting';
          }}
        />
        <VoiceSessionCompact
          isListening
          transcript="Compact transcript"
          onEnd={() => {
            window.__shellCoverageVoiceEnded = 'listening';
          }}
        />
        <VoiceSessionCompact
          isSpeaking
          interimTranscript="Compact interim"
          onEnd={() => {
            window.__shellCoverageVoiceEnded = 'speaking';
          }}
        />
        <VoiceOrbImp
          voiceState={VS.LISTENING}
          stopVoiceInput={() => {
            window.__shellCoverageVoiceStopped = true;
          }}
          isVoiceListening
          isVoiceSpeaking={false}
          voiceTranscript="Voice implementation transcript"
          voiceInterimTranscript=""
          noiseGateStatus="Gate open"
        />
      </div>
    </div>
  );
}

async function exerciseVoice(summary) {
  await withMounted(<VoiceHarness />, { name: 'voice-panels-orbs' }, async (host) => {
    await waitFor(() => host.querySelectorAll('button').length >= 8, 5000, 'voice controls');
    summary.voice.rendered += host.querySelectorAll('button, svg, [aria-label]').length;

    for (const button of Array.from(host.querySelectorAll('button')).slice(0, 10)) {
      if (await click(button)) summary.voice.interactions += 1;
    }

    const selects = Array.from(host.querySelectorAll('[role="combobox"]'));
    if (await click(selects[0])) {
      await click(findByText(document.body, 'Auto Detect', '[role="option"]'));
      summary.voice.interactions += 1;
    }
    if (await click(selects[1])) {
      await click(findByText(document.body, 'Standard', '[role="option"]'));
      summary.voice.interactions += 1;
    }
  });
}

const vaultRows = [
  {
    id: 'vault-row-1',
    key: 'SHELL_SECRET',
    type: 'workspace',
    created_at: '2026-06-19T08:00:00.000Z',
  },
];

function VaultCreateHarness() {
  const [open, setOpen] = useState(true);
  return (
    <div className="space-y-4">
      <VaultTable
        vaults={vaultRows}
        loading={false}
        onEdit={(vault) => {
          window.__shellCoverageVaultEdit = vault;
        }}
        onDelete={(vault) => {
          window.__shellCoverageVaultDelete = vault;
        }}
      />
      <VaultTable vaults={[]} loading onEdit={noop} onDelete={noop} />
      <CreateVaultDialog
        open={open}
        onOpenChange={setOpen}
        editVault={{ value: 'prefilled-from-selection' }}
        onVaultCreated={(vault) => {
          window.__shellCoverageVaultCreated = vault;
        }}
      />
    </div>
  );
}

function VaultEditHarness() {
  const [open, setOpen] = useState(true);
  return (
    <CreateVaultDialog
      open={open}
      onOpenChange={setOpen}
      editKey="EDITED_SECRET"
      editVault={{ key: 'EDITED_SECRET', value: 'previous-value', category: 'credential' }}
      onSecretCreated={(vault) => {
        window.__shellCoverageVaultUpdated = vault;
      }}
    />
  );
}

async function driveVaultTable(host, summary) {
  await waitFor(() => textOf(host).includes('SHELL_SECRET'), 5000, 'vault table row');
  summary.vault.rendered += host.querySelectorAll('table, button, [role="dialog"]').length;

  const eyeButton = host.querySelector('[aria-label="Eye SHELL_SECRET"]');
  if (await click(eyeButton)) summary.vault.interactions += 1;
  await waitFor(() => textOf(host).includes('shell-secret-value'), 5000, 'vault visible value');

  const copyButton = host.querySelector('[aria-label="Copy SHELL_SECRET"]');
  if (await click(copyButton)) summary.vault.interactions += 1;

  const actionsButton = host.querySelector('[aria-label="Actions"]');
  if (await click(actionsButton)) summary.vault.interactions += 1;
  if (await click(findButton(document.body, 'Edit'))) summary.vault.interactions += 1;
  if (await click(actionsButton)) summary.vault.interactions += 1;
  if (await click(findButton(document.body, 'Delete'))) summary.vault.interactions += 1;
}

async function driveVaultDialog(summary, mode) {
  const dialog = document.body.querySelector('[role="dialog"]');
  if (!dialog) return;
  const actionButton = Array.from(dialog.querySelectorAll('button')).at(-1);
  if (await click(actionButton)) summary.vault.interactions += 1;

  setValue(dialog.querySelector('#vault-key-name'), mode === 'edit' ? 'EDITED_SECRET' : 'SHELL_SECRET');
  setValue(dialog.querySelector('#vault-value'), mode === 'edit' ? 'updated-value' : 'created-value');
  summary.vault.interactions += 2;

  if (mode !== 'edit') {
    const trigger = dialog.querySelector('[role="combobox"]');
    if (await click(trigger)) {
      await click(findByText(document.body, 'project', '[role="option"]'));
      summary.vault.interactions += 1;
    }
  }

  if (await click(actionButton)) summary.vault.interactions += 1;
  await wait(300);
}

async function exerciseVault(summary) {
  await withMounted(<VaultCreateHarness />, { name: 'vault-table-dialog' }, async (host) => {
    await driveVaultTable(host, summary);
    await driveVaultDialog(summary, 'create');
  });

  await withMounted(<VaultEditHarness />, { name: 'vault-edit-dialog' }, async () => {
    summary.vault.rendered += 1;
    await driveVaultDialog(summary, 'edit');
  });
}

function AgentSidebarProbe() {
  const sidebar = useAgentSidebar();
  useEffect(() => {
    sidebar.selectAgent({ id: 'shell-agent' });
    sidebar.setLeftSidebarOpen(false);
  }, []);

  return (
    <div>
      <span data-agent-open={String(sidebar.isAgentSidebarOpen)}>
        {sidebar.selectedAgent?.id || 'none'}
      </span>
      <button type="button" onClick={() => sidebar.clearAgentSelection()}>
        clear-agent
      </button>
      <button type="button" onClick={() => sidebar.openCreateAgentDialog()}>
        create-agent
      </button>
    </div>
  );
}

function ResizeProbe() {
  const layout = useContext(ResizableLayoutContext);
  return (
    <div className="space-x-2">
      <button type="button" onClick={() => layout.onToggle()}>
        toggle-resize
      </button>
      <button type="button" onClick={() => layout.setPreview()}>
        preview-resize
      </button>
      <button type="button" onClick={() => layout.closePan()}>
        close-resize
      </button>
    </div>
  );
}

const navItems = [
  {
    label: 'HOME',
    items: [
      { title: 'Dashboard', url: '/dashboard', icon: LayoutDashboard },
      {
        title: 'Reports',
        url: '/reports',
        icon: Sparkles,
        items: [
          { title: 'Daily', url: '/reports/daily' },
          { title: 'External Docs', url: 'https://example.test/docs', external: true },
        ],
      },
      { title: 'Support', url: 'https://example.test/support', external: true, icon: LifeBuoy },
    ],
  },
];

function ShellHarness() {
  return (
    <div className="space-y-5">
      <AppBreadcrumbs items={[]} />
      <AppBreadcrumbs
        items={[
          { title: 'Home', href: '/dashboard' },
          { title: 'Shell' },
          { title: 'Coverage' },
        ]}
      />
      <div className="flex items-center gap-2">
        <SidebarCollapseToggle customState="expanded" onCustomToggle={() => {
          window.__shellCoverageCollapse = 'expanded';
        }} />
        <SidebarCollapseToggle customState="collapsed" onCustomToggle={() => {
          window.__shellCoverageCollapse = 'collapsed';
        }} />
        <LanguageSelect />
        <ThemeControls />
      </div>
      <TeamSwitcher azironName={tinyPng} />
      <NavMain items={navItems} />
      <AgentSidebarProbe />
      <ResizableLayout panelDock="right" className="h-[240px] border">
        <ResizableLayout.LeftPanel>
          <div className="p-3">
            Left panel
            <ResizeProbe />
          </div>
        </ResizableLayout.LeftPanel>
        <ResizableLayout.RightPanel isSelectedAgent>
          <div className="p-3">Right panel</div>
        </ResizableLayout.RightPanel>
      </ResizableLayout>
      <Link to="/shell-link">Shell Link</Link>
    </div>
  );
}

async function exerciseShell(summary) {
  await withMounted(<ShellHarness />, { name: 'shell-expanded', route: '/reports/daily' }, async (host) => {
    await waitFor(() => textOf(host).includes('Dashboard'), 5000, 'shell nav');
    summary.shell.rendered += host.querySelectorAll('a, button, nav, [data-sidebar]').length;

    for (const button of Array.from(host.querySelectorAll('button')).slice(0, 14)) {
      if (await click(button)) summary.shell.interactions += 1;
    }
    keydown(window, 'b');
    summary.shell.interactions += 1;

    const languageTrigger = host.querySelector('[role="combobox"]');
    if (await click(languageTrigger)) {
      await click(findByText(document.body, 'fr', '[role="option"]'));
      summary.shell.interactions += 1;
    }
  });

  await withMounted(<NavMain items={navItems} />, {
    name: 'shell-collapsed-nav',
    route: '/dashboard',
    sidebarDefaultOpen: false,
  }, async (host) => {
    await waitFor(() => host.querySelectorAll('button').length > 0, 5000, 'collapsed nav');
    summary.shell.rendered += host.querySelectorAll('button, a').length;
    const buttons = Array.from(host.querySelectorAll('button'));
    for (const button of buttons.slice(0, 4)) {
      await hover(button);
      if (await click(button)) summary.shell.interactions += 1;
    }
  });
}

const legacyPayload = {
  title: 'Legacy Shell Blocks',
  blocks: [
    { type: 'text', text: 'Legacy text branch' },
    { type: 'list', title: 'Legacy List', items: ['one', { label: 'two' }] },
    {
      type: 'metrics',
      title: 'Legacy Metrics',
      metrics: [{ label: 'Latency', value: 42, unit: 'ms' }],
    },
    {
      type: 'section',
      title: 'Legacy Section',
      children: [
        { type: 'card', title: 'Nested Card', children: [{ type: 'text', text: 'Nested text' }] },
        { type: 'unknown-panel', title: 'Unknown title', content: { rows: [1, 2, 3] } },
      ],
    },
    { type: 'row', children: [{ type: 'column', children: [{ type: 'text', text: 'Column text' }] }] },
  ],
};

const specPayload = {
  root: 'root',
  elements: {
    root: {
      type: 'Root',
      props: { title: 'Spec Root' },
      children: ['table', 'tabs', 'fallback'],
    },
    table: {
      type: 'Table',
      props: {
        headers: [{ key: 'name', label: 'Name' }, 'score'],
        rows: [{ name: 'Alpha', score: 10 }, { name: 'Beta', score: 12 }],
      },
      children: [],
    },
    tabs: {
      type: 'Tabs',
      props: { tabs: [{ label: 'First', content: 'First content' }] },
      children: [],
    },
    fallback: {
      type: 'FutureWidget',
      props: { title: 'Fallback Widget', nested: { ok: true } },
      children: [],
    },
  },
};

function JsonHarness() {
  return (
    <div className="space-y-4">
      <JsonRenderer data={legacyPayload} />
      <JsonRenderer data={specPayload} />
      <JsonRenderer data={{ blocks: null }} />
      <TableRenderer
        element={{
          props: {
            rows: [
              ['raw', 'row'],
              { name: 'Inferred', status: 'ok' },
              'primitive',
            ],
          },
        }}
      />
      <TableRenderer
        element={{
          props: {
            columns: [{ accessor: 'name', title: 'Name' }, { key: 'value', label: 'Value' }],
            data: [{ name: 'Column row', value: 7 }],
          },
        }}
      />
      <TimelineRenderer
        element={{ props: { events: [{ title: 'Started', description: 'Shell sweep started' }] } }}
      />
      <AccordionRenderer
        element={{
          props: {
            items: [
              { title: 'Open branch', content: 'Accordion content' },
              { label: 'Second branch', description: 'Second content' },
            ],
          },
        }}
      />
      <TabsRenderer
        element={{ props: { tabs: [{ label: 'Summary', content: 'Tab content' }, { title: 'Logs' }] } }}
      />
      <TreeRenderer element={{ props: { tree: { root: ['leaf'] } } }} />
      <MenuRenderer element={{ props: { items: [{ label: 'Menu one' }, 'Menu two'] } }} />
      <FallbackRenderer element={{ props: { title: 'Direct Fallback', payload: { a: 1 } } }}>
        <span>Fallback child</span>
      </FallbackRenderer>
    </div>
  );
}

async function exerciseJson(summary) {
  await withMounted(<JsonHarness />, { name: 'json-renderer-legacy-data' }, async (host) => {
    await waitFor(() => textOf(host).includes('Legacy text branch'), 5000, 'json renderer');
    summary.json.rendered += host.querySelectorAll('table, details, pre, [class*="rounded"]').length;

    for (const summaryNode of Array.from(host.querySelectorAll('summary'))) {
      if (await click(summaryNode)) summary.json.interactions += 1;
    }
  });
}

function PreviewHarness() {
  const [checked, setChecked] = useState(false);
  const imageFile = {
    id: 'image-file',
    name: 'diagram.png',
    size: 2048,
    type: 'image/png',
    status: 'uploaded',
    data: tinyPng,
  };
  const textFile = {
    id: 'text-file',
    name: 'notes.txt',
    size: 1024,
    type: 'text/plain',
    status: 'completed',
    preview: 'line one\nline two\nline three',
  };
  const csvBlob = new File(['name,status\nalpha,ready\nbeta,"needs, review"'], 'rows.csv', {
    type: 'text/csv',
  });
  const csvFile = {
    id: 'csv-file',
    name: 'rows.csv',
    size: csvBlob.size,
    type: 'text/csv',
    status: 'uploaded',
  };
  const docFile = {
    id: 'doc-file',
    name: 'legacy.doc',
    size: 4096,
    type: 'application/msword',
    status: 'uploaded',
  };
  const uploadFile = {
    id: 'upload-file',
    name: 'uploading.bin',
    size: 2000,
    type: 'application/octet-stream',
    status: 'uploading',
    progress: 66,
  };
  const errorFile = {
    id: 'error-file',
    name: 'broken.bin',
    size: 2000,
    type: 'application/octet-stream',
    status: 'error',
    error: 'Upload failed',
  };
  const downloadFile = {
    id: 'download-file',
    name: 'download.txt',
    size: 1000,
    type: 'text/plain',
    status: 'completed',
    data: 'data:text/plain;base64,ZG93bmxvYWQ=',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <FileTypeThumbnail file={{ name: 'proposal.pdf' }} />
        <FileTypeThumbnail file={{ name: 'sheet.xlsx?download=1' }} />
        <FileTypeThumbnail file={{ extension: 'webp' }} />
        <FileTypeThumbnail file={{ name: 'archive.abcdef' }} />
        <FileTypeThumbnail file={null} />
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <FilePreviewThumbnail fileObj={imageFile} onRemove={() => {
          window.__shellCoverageRemoved = 'image';
        }} />
        <FilePreviewThumbnail fileObj={textFile} showCheckbox isChecked={checked} onCheckedChange={(_, next) => {
          setChecked(next);
          window.__shellCoverageChecked = next;
        }} />
        <FilePreviewThumbnail file={csvBlob} fileObj={csvFile} showCheckbox isChecked={false} onCheckedChange={() => {
          window.__shellCoverageCsvChecked = true;
        }} />
        <FilePreviewThumbnail fileObj={docFile} onRemove={() => {
          window.__shellCoverageRemoved = 'doc';
        }} />
        <FilePreviewThumbnail fileObj={uploadFile} onRemove={() => {
          window.__shellCoverageRemoved = 'uploading';
        }} />
        <FilePreviewThumbnail fileObj={errorFile} showCheckbox isChecked={false} onCheckedChange={() => {
          window.__shellCoverageErrorChecked = true;
        }} />
        <FilePreviewThumbnail fileObj={downloadFile} />
      </div>

      <div className="grid h-40 grid-cols-3 gap-3">
        <ImagePreview fileObj={{ name: 'inline-image.png', data: tinyPng }} alt="inline image" />
        <TextPreview fileObj={{ name: 'inline.txt', data: 'data:text/plain;base64,b25lCnR3bw==' }} />
        <CsvPreview file={csvBlob} fileObj={csvFile} />
      </div>

      <DocumentPreview
        documentData={{
          data: {
            metadata: {
              files_metadata: [{ file_size: 3072 }],
              title: 'Nested Policy Binder.pdf',
            },
          },
        }}
        onDownload={() => {
          window.__shellCoverageDocumentDownload = true;
        }}
        onPreview={() => {
          window.__shellCoverageDocumentPreview = true;
        }}
      />
      <DocumentPreview
        documentData={{ filename: 'Fallback Name.docx', metadata: { fileSize: 2048 } }}
      />
    </div>
  );
}

async function exercisePreviews(summary) {
  await withMounted(<PreviewHarness />, { name: 'small-preview-file-components' }, async (host) => {
    await waitFor(() => textOf(host).includes('Nested Policy Binder.pdf'), 5000, 'preview cards');
    await wait(250);
    summary.previews.rendered += host.querySelectorAll('[data-testid="file-preview-thumbnail"], img, table, pre, button, span').length;

    const cards = Array.from(host.querySelectorAll('[data-testid="file-thumbnail-card"]'));
    for (const card of cards) {
      await hover(card);
    }

    const remove = host.querySelector('[data-testid="file-thumbnail-remove"]');
    if (await click(remove)) summary.previews.interactions += 1;

    for (const checkbox of Array.from(host.querySelectorAll('[role="checkbox"]'))) {
      if (await click(checkbox)) summary.previews.interactions += 1;
    }

    const actionButton = findButton(host, 'File actions');
    if (await click(actionButton)) summary.previews.interactions += 1;
    if (await click(findButton(document.body, 'Download file'))) summary.previews.interactions += 1;

    for (const button of Array.from(host.querySelectorAll('button')).slice(-4)) {
      if (await click(button)) summary.previews.interactions += 1;
    }
  });
}

export async function exerciseShellBranchGapCoverage() {
  installBrowserMocks();
  const summary = {
    coveredModules: TARGET_MODULES,
    voice: { rendered: 0, interactions: 0 },
    vault: { rendered: 0, interactions: 0 },
    shell: { rendered: 0, interactions: 0 },
    json: { rendered: 0, interactions: 0 },
    previews: { rendered: 0, interactions: 0 },
    errors: [],
  };

  const sections = [
    () => exerciseVoice(summary),
    () => exerciseVault(summary),
    () => exerciseShell(summary),
    () => exerciseJson(summary),
    () => exercisePreviews(summary),
  ];

  for (const section of sections) {
    try {
      await section();
    } catch (error) {
      summary.errors.push(error?.message || String(error));
    }
  }

  summary.errors.push(...window.__shellBranchGapCoverageErrors);
  return summary;
}
