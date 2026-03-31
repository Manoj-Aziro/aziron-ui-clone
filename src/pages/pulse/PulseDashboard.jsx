import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchDashboard,
  runDashboard,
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
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  ArrowLeft, Database, Loader2, RefreshCw, Pencil,
  ChevronDown, ChevronUp, Square, Send, Plus,
} from 'lucide-react';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { useVaults } from '@/hooks/useVaults';
import { cn } from '@/lib/utils';

// ── DB credentials (shared between edit panel + connect dialog) ───────────────
const DEFAULT_CREDS = {
  source_type: 'postgres', host: '', port: 5432,
  database: '', username: '', password: '', ssl: false,
};

const CredentialsPanel = ({ creds, onChange, disabled }) => {
  const [open, setOpen] = useState(false);
  const hasHost = creds.host.trim() !== '';
  return (
    <div className="border rounded-lg overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} disabled={disabled}
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-muted/40 hover:bg-muted/60 transition-colors">
        <span className="flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-muted-foreground" />
          {hasHost
            ? <span>{creds.source_type} · {creds.host}:{creds.port}/{creds.database}</span>
            : <span className="text-muted-foreground">Connect data source (optional)</span>}
        </span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="p-2 grid gap-2 border-t bg-background text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Type</Label>
              <select className="w-full border rounded px-2 py-1 text-xs bg-background mt-0.5"
                value={creds.source_type} onChange={(e) => onChange({ ...creds, source_type: e.target.value })} disabled={disabled}>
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
            <Input className="h-7 text-xs mt-0.5" value={creds.database}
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

// ── Edit / Regenerate panel (right side) ─────────────────────────────────────
const EditPanel = ({ dashboardId, originalPrompt, onRegenerated }) => {
  const dispatch = useDispatch();
  const token = useSelector((s) => s.auth?.token);
  const { generationStatus, generationEvents } = useSelector((s) => s.pulse);
  const [prompt, setPrompt] = useState(originalPrompt ?? '');
  const [creds, setCreds] = useState(DEFAULT_CREDS);
  const [showCreds, setShowCreds] = useState(false);
  const textareaRef = useRef(null);
  const abortRef = useRef(null);
  const generatedIdRef = useRef(null);
  const isGenerating = generationStatus === 'generating';

  // Vault variables for {{variable}} injection in prompts
  const { vaults } = useVaults();
  const mentionData = vaults?.flatMap((v) =>
    v.variables?.map((variable) => ({ value: variable.key, label: variable.key })) ?? []
  ) ?? [];

  useEffect(() => { if (originalPrompt) setPrompt(originalPrompt); }, [originalPrompt]);

  const handleRegenerate = useCallback(async () => {
    if (!prompt.trim() || isGenerating) return;
    dispatch(clearGenerationEvents());
    dispatch(setGenerationStatus('generating'));
    generatedIdRef.current = null;

    const baseUrl = getBackendBaseUrl();
    const url = `${baseUrl}${API_ENDPOINTS.PULSE.GENERATE}`;
    const controller = new AbortController();
    abortRef.current = controller;

    const body = { prompt, dashboard_id: dashboardId };
    if (creds.host.trim()) body.credentials = { ...creds, port: Number(creds.port) };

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

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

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
            onRegenerated(result.config);
          }
          if (type === 'error') {
            dispatch(addGenerationEvent(event));
            dispatch(setGenerationStatus('error'));
          }
          if (type === 'done') {
            dispatch(setGenerationStatus(generatedIdRef.current ? 'done' : 'error'));
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        dispatch(addGenerationEvent({
          type: 'error',
          event_type: 'error',
          event: { type: 'error' },
          message: { content: `Failed: ${err.message}` },
        }));
        dispatch(setGenerationStatus('error'));
      }
    }
  }, [prompt, creds, dashboardId, isGenerating, token, dispatch, onRegenerated]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleRegenerate();
    }
  };

  const handleClear = () => {
    setPrompt('');
    textareaRef.current?.clear?.();
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Scrollable progress area */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <PulseGenerationProgress events={generationEvents} isStreaming={isGenerating} />
      </div>

      {/* Footer: same layout as AgentChatSidebar */}
      <SidebarFooter
        className={cn(
          'flex flex-col relative bg-background backdrop-blur',
          'supports-[backdrop-filter]:bg-background',
          'border-t border-secondary px-2 pb-4 h-auto'
        )}
      >
        <div className="flex flex-col gap-2 h-full">
          {/* DB credentials (shown when toggled) */}
          {showCreds && (
            <div className="pb-2 border-b border-border/40">
              <CredentialsPanel creds={creds} onChange={setCreds} disabled={isGenerating} />
            </div>
          )}

          <div className="flex flex-col h-full overflow-hidden">
            {/* Prompt editor */}
            <div className="flex-1 overflow-y-auto min-h-[80px] max-h-[160px]">
              <CustomMentionsEditor
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe changes or regenerate…"
                mentionData={mentionData}
                menuHeader="Vault Variables"
                mentionTriggers={['{{']}
                disabled={isGenerating}
                className={cn('border-0 focus-visible:ring-0 text-sm')}
              />
            </div>

            {/* Bottom toolbar */}
            <div className="flex flex-wrap items-center gap-1 pr-2 justify-between pt-2 flex-shrink-0">
              <div className="flex items-center">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant="ghost" onClick={handleClear}
                      disabled={isGenerating} aria-label="Clear prompt" className="h-8 w-8">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Clear prompt</TooltipContent>
                </Tooltip>
              </div>

              <div className="flex gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant={showCreds ? 'secondary' : 'ghost'}
                      onClick={() => setShowCreds((s) => !s)} disabled={isGenerating}
                      aria-label="Toggle data source" className="h-8 w-8">
                      <Database className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Connect data source</TooltipContent>
                </Tooltip>

                <Button
                  onClick={isGenerating ? () => { abortRef.current?.abort(); dispatch(setGenerationStatus('idle')); } : handleRegenerate}
                  disabled={!isGenerating && !prompt.trim()}
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  aria-label={isGenerating ? 'Stop' : 'Regenerate'}
                >
                  {isGenerating
                    ? <Square className="h-4 w-4" fill="currentColor" />
                    : <Send className="h-4 w-4" />
                  }
                </Button>
              </div>
            </div>
          </div>
        </div>
      </SidebarFooter>
    </div>
  );
};

// ── Main page ─────────────────────────────────────────────────────────────────
const PulseDashboard = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { currentDashboard, currentLoading, currentError, widgetData, runLoading, runError } =
    useSelector((s) => s.pulse);

  const [connectOpen, setConnectOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [creds, setCreds] = useState(DEFAULT_CREDS);
  const [liveConfig, setLiveConfig] = useState(null);

  useEffect(() => {
    if (id) dispatch(fetchDashboard(id));
  }, [id, dispatch]);

  useEffect(() => { setLiveConfig(null); }, [id]);

  const handleRun = () => {
    dispatch(runDashboard({ id, credentials: { ...creds, port: Number(creds.port) } }));
    setConnectOpen(false);
  };

  const handleRegenerated = (newConfig) => {
    setLiveConfig(newConfig);
    // Keep panel open to show success state
  };

  const storedConfig = currentDashboard?.config
    ? typeof currentDashboard.config === 'string'
      ? JSON.parse(currentDashboard.config)
      : currentDashboard.config
    : null;

  const config = liveConfig ?? storedConfig;
  const hasSQLQueries = config?.sql_queries?.length > 0;

  if (currentLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (currentError || !currentDashboard) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-muted-foreground">
        <p>Dashboard not found.</p>
        <Link to="/pulse">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" />Back to Pulse
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden">
      {/* ── Left: dashboard canvas ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-3 sm:px-5 py-3 border-b flex-shrink-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/pulse">
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate leading-tight">{currentDashboard.title}</h1>
              {currentDashboard.source_label && (
                <p className="text-[10px] text-muted-foreground truncate hidden sm:block">{currentDashboard.source_label}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <Button
              variant={editOpen ? 'default' : 'outline'}
              size="sm"
              className="h-8"
              onClick={() => setEditOpen((o) => !o)}
            >
              <Pencil className="h-3.5 w-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">Edit</span>
            </Button>
            {Object.keys(widgetData).length > 0 && (
              <Button variant="outline" size="sm" className="h-8" onClick={() => setConnectOpen(true)}>
                <RefreshCw className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            )}
            {hasSQLQueries && (
              <Button size="sm" className="h-8" onClick={() => setConnectOpen(true)}>
                <Database className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Connect &amp; Run</span>
              </Button>
            )}
          </div>
        </div>

        {runError && (
          <p className="text-xs text-destructive px-5 pt-2">
            {typeof runError === 'string' ? runError : runError?.message ?? 'Run failed'}
          </p>
        )}

        {/* Dashboard grid */}
        <div className="flex-1 overflow-auto p-3 sm:p-5">
          {config && <DashboardRenderer config={config} widgetData={widgetData} />}
        </div>
      </div>

      {/* ── Right: edit panel — responsive sidebar ── */}
      {editOpen && (
        <div className="w-80 xl:w-96 flex-shrink-0 border-l bg-background flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b flex-shrink-0">
            <span className="text-sm font-semibold">Edit Dashboard</span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditOpen(false)}>
              <span className="sr-only">Close</span>✕
            </Button>
          </div>
          <div className="flex-1 overflow-hidden">
            <EditPanel
              dashboardId={id}
              originalPrompt={currentDashboard.original_prompt}
              onRegenerated={handleRegenerated}
            />
          </div>
        </div>
      )}

      {/* Connect & Run dialog */}
      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Connect Data Source</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label>Type</Label>
                <select className="border rounded px-2 py-1 text-sm bg-background"
                  value={creds.source_type} onChange={(e) => setCreds((c) => ({ ...c, source_type: e.target.value }))}>
                  <option value="postgres">PostgreSQL</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <Label>Port</Label>
                <Input type="number" value={creds.port} onChange={(e) => setCreds((c) => ({ ...c, port: e.target.value }))} />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Label>Host</Label>
              <Input placeholder="db.example.com" value={creds.host} onChange={(e) => setCreds((c) => ({ ...c, host: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-1">
              <Label>Database</Label>
              <Input value={creds.database} onChange={(e) => setCreds((c) => ({ ...c, database: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label>Username</Label>
                <Input value={creds.username} onChange={(e) => setCreds((c) => ({ ...c, username: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1">
                <Label>Password</Label>
                <Input type="password" value={creds.password} onChange={(e) => setCreds((c) => ({ ...c, password: e.target.value }))} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Credentials are used only for this request and are never stored.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConnectOpen(false)}>Cancel</Button>
            <Button onClick={handleRun} disabled={runLoading || !creds.host || !creds.database}>
              {runLoading ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Running…</> : 'Run Queries'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PulseDashboard;
