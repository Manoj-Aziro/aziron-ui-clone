import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import html2canvas from 'html2canvas';
import {
  setCurrentDashboard,
  setGenerationStatus,
  addGenerationEvent,
  clearGenerationEvents,
} from '@/redux/slices/pulseDashboardSlice';
import DashboardRenderer from '@/components/pulse/DashboardRenderer';
import { PulseGenerationProgress } from '@/components/pulse/PulseGenerationProgress';
import { CustomMentionsEditor } from '@/components/agent/CustomMentionsEditor';
import { SidebarFooter } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { useVaults } from '@/hooks/useVaults';
import { cn } from '@/lib/utils';
import {
  Sparkles, LayoutDashboard, Database,
  ChevronDown, ChevronUp, Square, Send, Plus, MessageSquare,
} from 'lucide-react';

// ── DB credentials panel ─────────────────────────────────────────────────────
const DEFAULT_CREDS = {
  source_type: 'postgres', host: '', port: 5432,
  database: '', username: '', password: '', ssl: false,
};

const CredentialsPanel = ({ creds, onChange, disabled }) => {
  const [open, setOpen] = useState(false);
  const hasHost = creds.host.trim() !== '';

  return (
    <div className="border rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-muted/40 hover:bg-muted/60 transition-colors"
      >
        <span className="flex items-center gap-2">
          <Database className="h-3.5 w-3.5 text-muted-foreground" />
          {hasHost
            ? <span className="text-foreground">{creds.source_type} · {creds.host}:{creds.port}/{creds.database}</span>
            : <span className="text-muted-foreground">Connect a data source (optional)</span>
          }
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="p-3 grid gap-2 border-t bg-background">
          <p className="text-xs text-muted-foreground">
            Providing credentials lets AI discover your real schema and write accurate queries.
            Credentials are used only during generation — never stored.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Type</Label>
              <select
                className="w-full border rounded px-2 py-1 text-xs bg-background mt-0.5"
                value={creds.source_type}
                onChange={(e) => onChange({ ...creds, source_type: e.target.value })}
                disabled={disabled}
              >
                <option value="postgres">PostgreSQL</option>
              </select>
            </div>
            <div>
              <Label className="text-xs">Port</Label>
              <Input className="h-7 text-xs mt-0.5" type="number" value={creds.port}
                onChange={(e) => onChange({ ...creds, port: Number(e.target.value) })} disabled={disabled} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Host</Label>
            <Input className="h-7 text-xs mt-0.5" placeholder="db.example.com" value={creds.host}
              onChange={(e) => onChange({ ...creds, host: e.target.value })} disabled={disabled} />
          </div>
          <div>
            <Label className="text-xs">Database</Label>
            <Input className="h-7 text-xs mt-0.5" placeholder="my_database" value={creds.database}
              onChange={(e) => onChange({ ...creds, database: e.target.value })} disabled={disabled} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Username</Label>
              <Input className="h-7 text-xs mt-0.5" value={creds.username}
                onChange={(e) => onChange({ ...creds, username: e.target.value })} disabled={disabled} />
            </div>
            <div>
              <Label className="text-xs">Password</Label>
              <Input className="h-7 text-xs mt-0.5" type="password" value={creds.password}
                onChange={(e) => onChange({ ...creds, password: e.target.value })} disabled={disabled} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Main page ────────────────────────────────────────────────────────────────
const PulseBuilder = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { generationStatus, generationEvents } = useSelector((s) => s.pulse);
  const token = useSelector((s) => s.auth?.token);

  const [prompt, setPrompt] = useState('');
  const [creds, setCreds] = useState(DEFAULT_CREDS);
  const [showCreds, setShowCreds] = useState(false);
  const [preview, setPreview] = useState(null);
  const [viewDashboardId, setViewDashboardId] = useState(null);
  const [sentMessages, setSentMessages] = useState([]); // chat history: [{text, id}]
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const chatScrollRef = useRef(null);
  const textareaRef = useRef(null);
  const abortRef = useRef(null);
  const generatedIdRef = useRef(null);
  const promptRef = useRef(''); // stable ref for QA retry loop
  const dashboardPreviewRef = useRef(null);
  const qaAttemptRef = useRef(0);

  const isGenerating = generationStatus === 'generating';

  // Keep promptRef in sync for use inside async callbacks
  useEffect(() => { promptRef.current = prompt; }, [prompt]);

  // Auto-scroll chat to bottom when new messages or events arrive
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [sentMessages, generationEvents]);

  // ── Stage 4: Visual QA — fires after dashboard renders ───────────────────
  useEffect(() => {
    if (!preview || !generatedIdRef.current) return;

    const dashboardId = generatedIdRef.current;
    const originalPrompt = promptRef.current;

    const runVisualQA = async () => {
      const el = dashboardPreviewRef.current;
      if (!el) return;

      // Small delay so the DOM has fully painted
      await new Promise((r) => setTimeout(r, 400));

      dispatch(addGenerationEvent({
        type: 'progress', event_type: 'progress',
        event: { type: 'progress', action: 'visual_qa_running' },
        message: { content: `Taking screenshot and analysing rendered output (attempt ${qaAttemptRef.current + 1})…` },
      }));

      let screenshot;
      try {
        const canvas = await html2canvas(el, { scale: 1, useCORS: true, logging: false });
        screenshot = canvas.toDataURL('image/png').replace('data:image/png;base64,', '');
      } catch {
        // Screenshot failed — skip QA, show View Dashboard button
        setViewDashboardId(dashboardId);
        return;
      }

      try {
        const baseUrl = getBackendBaseUrl();
        const qaAbort = new AbortController();
        const qaTimer = setTimeout(() => qaAbort.abort(), 20_000); // 20s hard timeout

        let res;
        try {
          res = await fetch(`${baseUrl}${API_ENDPOINTS.PULSE.VISUAL_QA(dashboardId)}`, {
            method: 'POST',
            signal: qaAbort.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ screenshot, original_prompt: originalPrompt, attempt: qaAttemptRef.current + 1 }),
          });
        } finally {
          clearTimeout(qaTimer);
        }

        if (!res.ok) throw new Error(`QA HTTP ${res.status}`);
        const qaResult = await res.json();

        // Show per-widget observations if available
        if (qaResult.observations) {
          dispatch(addGenerationEvent({
            type: 'progress', event_type: 'progress',
            event: { type: 'progress', action: 'visual_qa_observations' },
            message: { content: qaResult.observations },
          }));
        }

        if (qaResult.valid || qaAttemptRef.current >= 2) {
          dispatch(addGenerationEvent({
            type: 'progress', event_type: 'progress',
            event: { type: 'progress', action: 'visual_qa_passed' },
            message: { content: qaResult.valid ? `Visual QA passed — score ${qaResult.score}/100` : 'Max QA iterations reached — proceeding' },
          }));
          setViewDashboardId(dashboardId);
        } else {
          // QA failed — show reasoning and auto-retry generation with corrections appended
          qaAttemptRef.current += 1;
          dispatch(addGenerationEvent({
            type: 'progress', event_type: 'progress',
            event: { type: 'progress', action: 'visual_qa_fixing' },
            message: { content: `Score ${qaResult.score}/100 — ${qaResult.reasoning || qaResult.corrections}` },
          }));
          // Auto-trigger regeneration with correction hint
          const correctedPrompt = `${originalPrompt}\n\nCorrection needed: ${qaResult.corrections}`;
          setPrompt(correctedPrompt);
          promptRef.current = correctedPrompt;
          handleGenerateWithPrompt(correctedPrompt, dashboardId);
        }
      } catch {
        // QA network error — show View Dashboard button anyway
        setViewDashboardId(dashboardId);
      }
    };

    runVisualQA();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  // Vault variables for mention injection (e.g. {{db_password}}, {{github_token}})
  const { vaults } = useVaults();
  const mentionData = vaults?.flatMap((v) =>
    v.variables?.map((variable) => ({ value: variable.key, label: variable.key })) ?? []
  ) ?? [];

  // Core SSE generation — accepts explicit prompt + optional dashboardId for update mode
  const handleGenerateWithPrompt = useCallback(async (activePrompt, dashboardId = null) => {
    if (!activePrompt?.trim()) return;

    dispatch(setGenerationStatus('generating'));
    // Only clear the canvas on first generation. During iteration keep the
    // old dashboard visible until the new config arrives in the SSE stream.
    if (!dashboardId) setPreview(null);

    const baseUrl = getBackendBaseUrl();
    const url = `${baseUrl}${API_ENDPOINTS.PULSE.GENERATE}`;
    const controller = new AbortController();
    abortRef.current = controller;

    const body = { prompt: activePrompt };
    if (dashboardId) body.dashboard_id = dashboardId;
    if (creds.host.trim()) {
      body.credentials = { ...creds, port: Number(creds.port) };
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => `HTTP ${response.status}`);
        throw new Error(text || `HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (!raw || raw === '{}') continue;

          let event;
          try { event = JSON.parse(raw); } catch { continue; }

          const type = event.type ?? event.event_type ?? event.event?.type;

          if (type === 'progress') {
            dispatch(addGenerationEvent(event));
          }

          if (type === 'dashboard_generated' && event.result) {
            const result = typeof event.result === 'string' ? JSON.parse(event.result) : event.result;
            generatedIdRef.current = result.dashboard_id;
            dispatch(setCurrentDashboard({ id: result.dashboard_id, config: result.config }));
            setPreview(result.config); // triggers Stage 4 QA via useEffect
          }

          if (type === 'error') {
            dispatch(addGenerationEvent(event));
            dispatch(setGenerationStatus('error'));
          }

          if (type === 'done') {
            // Don't navigate here — Stage 4 Visual QA will navigate after validation
            dispatch(setGenerationStatus(generatedIdRef.current ? 'done' : 'error'));
            if (!generatedIdRef.current) {
              // Generation failed — no QA, nothing to navigate to
            }
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        dispatch(addGenerationEvent({
          type: 'error',
          event_type: 'error',
          event: { type: 'error' },
          message: { content: `Connection failed: ${err.message}` },
        }));
        dispatch(setGenerationStatus('error'));
      }
    }
  }, [creds, token, dispatch]);

  // Public handler — resets state and starts generation.
  // If a dashboard already exists (viewDashboardId), passes it as update mode
  // so the backend loads the existing config for targeted corrections.
  const handleGenerate = useCallback(() => {
    if (!prompt.trim() || isGenerating) return;
    const activePrompt = prompt;
    setSentMessages((prev) => [...prev, { text: activePrompt, id: Date.now() }]);
    setPrompt('');
    textareaRef.current?.clear?.();
    dispatch(clearGenerationEvents());
    qaAttemptRef.current = 0;
    generatedIdRef.current = null;
    const existingId = viewDashboardId;
    setViewDashboardId(null);
    handleGenerateWithPrompt(activePrompt, existingId);
  }, [prompt, isGenerating, dispatch, handleGenerateWithPrompt, viewDashboardId]);

  const handleCancel = () => {
    abortRef.current?.abort();
    dispatch(setGenerationStatus('idle'));
  };

  const handleClear = () => {
    setPrompt('');
    textareaRef.current?.clear?.();
    setSentMessages([]);
    dispatch(clearGenerationEvents());
    setPreview(null);
    setViewDashboardId(null);
    generatedIdRef.current = null;
    qaAttemptRef.current = 0;
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleGenerate();
    }
  };

  // Shared chat panel content (rendered in both sidebar and Sheet)
  const chatPanelContent = (
    <div className="flex flex-col h-full overflow-hidden bg-background">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b flex-shrink-0">
        <Sparkles className="h-4 w-4 text-primary" />
        <h2 className="font-semibold text-sm">New Dashboard</h2>
      </div>

      {/* Scrollable content */}
      <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3">
        {sentMessages.slice(0, -1).map((msg) => (
          <div key={msg.id} className="flex justify-end">
            <div className="bg-primary text-primary-foreground text-xs rounded-2xl rounded-tr-sm px-3 py-2 max-w-[85%] break-words">
              {msg.text}
            </div>
          </div>
        ))}

        {sentMessages.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex justify-end">
              <div className="bg-primary text-primary-foreground text-xs rounded-2xl rounded-tr-sm px-3 py-2 max-w-[85%] break-words">
                {sentMessages[sentMessages.length - 1].text}
              </div>
            </div>
            <PulseGenerationProgress
              events={generationEvents}
              isStreaming={isGenerating}
              onView={viewDashboardId ? () => navigate(`/pulse/${viewDashboardId}`) : undefined}
            />
          </div>
        )}

        {sentMessages.length === 0 && (
          <div className="flex-1 flex items-center justify-center text-center text-muted-foreground py-8">
            <div>
              <Sparkles className="h-8 w-8 mx-auto mb-2 opacity-20" />
              <p className="text-xs">Describe the dashboard you want to build</p>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <SidebarFooter
        className={cn(
          'flex flex-col relative bg-background backdrop-blur',
          'supports-[backdrop-filter]:bg-background',
          'border-t border-secondary px-2 pb-4 h-auto',
        )}
      >
        <div className="flex flex-col gap-2 h-full">
          {showCreds && (
            <div className="pb-2 border-b border-border/40">
              <CredentialsPanel creds={creds} onChange={setCreds} disabled={isGenerating} />
            </div>
          )}
          <div className="flex flex-col h-full overflow-hidden">
            <div className="flex-1 overflow-y-auto min-h-[80px] max-h-[200px]">
              <CustomMentionsEditor
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe the dashboard you want to build…"
                mentionData={mentionData}
                menuHeader="Vault Variables"
                mentionTriggers={['/{{']}
                disabled={isGenerating}
                className={cn('border-0 focus-visible:ring-0 text-sm')}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 pr-2 justify-between pt-2 flex-shrink-0">
              <div className="flex items-center">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant="ghost" onClick={handleClear}
                      disabled={isGenerating} aria-label="Clear" className="h-8 w-8">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Clear</TooltipContent>
                </Tooltip>
              </div>
              <div className="flex gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant={showCreds ? 'secondary' : 'ghost'}
                      onClick={() => setShowCreds((s) => !s)} disabled={isGenerating}
                      aria-label="Data source" className="h-8 w-8">
                      <Database className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Connect data source</TooltipContent>
                </Tooltip>
                <Button
                  onClick={isGenerating ? handleCancel : handleGenerate}
                  disabled={!isGenerating && !prompt.trim()}
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  aria-label={isGenerating ? 'Stop' : 'Generate'}
                >
                  {isGenerating
                    ? <Square className="h-4 w-4" fill="currentColor" />
                    : <Send className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </SidebarFooter>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden">
      {/* ── Canvas ── */}
      <div className="flex-1 overflow-auto bg-muted/10 relative min-w-0">
        {!preview && !isGenerating && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center text-muted-foreground p-8">
            <LayoutDashboard className="h-16 w-16 opacity-10" />
            <p className="text-sm font-medium">Dashboard preview will appear here</p>
            <p className="text-xs opacity-60 max-w-xs">
              Describe a dashboard in the panel on the right. Optionally connect a database so AI can discover your real schema.
            </p>
            {/* Mobile: open chat button */}
            <Button
              size="sm"
              className="mt-2 gap-1.5 md:hidden"
              onClick={() => setMobileSheetOpen(true)}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Open builder
            </Button>
          </div>
        )}
        {isGenerating && !preview && (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Sparkles className="h-8 w-8 animate-pulse text-primary" />
            <p className="text-sm">AI is building your dashboard…</p>
          </div>
        )}
        {isGenerating && preview && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 rounded-full border bg-background/90 backdrop-blur px-3 py-1.5 text-xs text-muted-foreground shadow-sm pointer-events-none">
            <Sparkles className="h-3 w-3 animate-pulse text-primary" />
            Updating dashboard…
          </div>
        )}
        {preview && (
          <div className="p-3 sm:p-5" ref={dashboardPreviewRef}>
            <DashboardRenderer config={preview} />
          </div>
        )}

        {/* Mobile: floating chat button when panel is closed */}
        {!mobileSheetOpen && sentMessages.length > 0 && (
          <Button
            size="icon"
            className="fixed bottom-6 right-6 h-12 w-12 rounded-full shadow-lg md:hidden z-20"
            onClick={() => setMobileSheetOpen(true)}
          >
            <MessageSquare className="h-5 w-5" />
          </Button>
        )}
      </div>

      {/* ── Right panel: sidebar on md+, Sheet on mobile ── */}

      {/* Mobile Sheet */}
      <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <SheetContent side="right" className="p-0 w-full sm:max-w-sm flex flex-col">
          <SheetHeader className="sr-only">
            <SheetTitle>Dashboard Builder</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-hidden">
            {chatPanelContent}
          </div>
        </SheetContent>
      </Sheet>

      {/* Desktop sidebar */}
      <div className="hidden md:flex w-80 xl:w-96 flex-shrink-0 border-l flex-col bg-background overflow-hidden">
        {chatPanelContent}
      </div>
    </div>
  );
};

export default PulseBuilder;
