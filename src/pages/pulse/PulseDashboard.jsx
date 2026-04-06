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
import { getVaultValue } from '@/services/apiService';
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
  // Set of vault variable keys the user has selected to inject as env vars
  const [selectedVaultKeys, setSelectedVaultKeys] = useState(new Set());
  const [liveConfig, setLiveConfig] = useState(null);
  const autoRanRef = useRef(null); // tracks which dashboard id has been auto-run

  const { vaults } = useVaults();

  useEffect(() => {
    if (id) dispatch(fetchDashboard(id));
  }, [id, dispatch]);

  useEffect(() => {
    setLiveConfig(null);
    autoRanRef.current = null;
  }, [id]);

  // Auto-detect ctx.env('KEY') calls in widget_scripts and pre-select matching vault keys
  useEffect(() => {
    if (!currentDashboard?.widget_scripts) return;
    const scripts = typeof currentDashboard.widget_scripts === 'string'
      ? currentDashboard.widget_scripts
      : JSON.stringify(currentDashboard.widget_scripts);
    const matches = [...scripts.matchAll(/ctx\.env\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
    if (matches.length > 0) setSelectedVaultKeys(new Set(matches));
  }, [currentDashboard?.widget_scripts]);

  // Agentic auto-run: when dashboard loads with widget_scripts and no live data yet,
  // silently resolve vault keys and dispatch runDashboard without any user action.
  useEffect(() => {
    if (!currentDashboard?.widget_scripts) return;
    const scriptsStr = typeof currentDashboard.widget_scripts === 'string'
      ? currentDashboard.widget_scripts
      : JSON.stringify(currentDashboard.widget_scripts);
    if (!scriptsStr || scriptsStr === '{}' || scriptsStr === 'null') return;
    if (Object.keys(widgetData).length > 0) return; // already populated
    if (runLoading) return;
    if (autoRanRef.current === id) return; // already triggered for this dashboard
    autoRanRef.current = id;

    const requiredKeys = [
      ...new Set(
        [...scriptsStr.matchAll(/ctx\.env\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1])
      ),
    ];

    const autoRun = async () => {
      const envVars = {};
      if (requiredKeys.length > 0) {
        const entries = await Promise.all(
          requiredKeys.map(async (key) => {
            try {
              const res = await getVaultValue(key);
              return [key, res?.data?.data?.value ?? ''];
            } catch {
              return [key, ''];
            }
          })
        );
        entries.forEach(([k, v]) => { if (v) envVars[k] = v; });
      }
      dispatch(runDashboard({
        id,
        credentials: {
          ...DEFAULT_CREDS,
          ...(Object.keys(envVars).length > 0 ? { env_vars: envVars } : {}),
        },
      }));
    };

    autoRun();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDashboard?.widget_scripts, id]);

  const handleRun = async () => {
    setConnectOpen(false);
    const payload = { ...creds, port: Number(creds.port) };

    // Resolve selected vault variable values in parallel, then dispatch
    if (selectedVaultKeys.size > 0) {
      const entries = await Promise.all(
        [...selectedVaultKeys].map(async (key) => {
          try {
            const res = await getVaultValue(key);
            const val = res?.data?.data?.value ?? '';
            return [key, val];
          } catch {
            return [key, ''];
          }
        })
      );
      const envVarsMap = Object.fromEntries(entries.filter(([, v]) => v !== ''));
      if (Object.keys(envVarsMap).length > 0) payload.env_vars = envVarsMap;
    }

    dispatch(runDashboard({ id, credentials: payload }));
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
            <Button
              size="sm"
              className="h-8"
              onClick={() => setConnectOpen(true)}
              disabled={runLoading}
            >
              {runLoading
                ? <Loader2 className="h-3.5 w-3.5 animate-spin sm:mr-1.5" />
                : <RefreshCw className="h-3.5 w-3.5 sm:mr-1.5" />}
              <span className="hidden sm:inline">{Object.keys(widgetData).length > 0 ? 'Refresh' : 'Run'}</span>
            </Button>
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

      {/* Run dialog — env vars + optional SQL creds */}
      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Run Dashboard</DialogTitle>
            <p className="text-xs text-muted-foreground pt-1">
              Inject Vault secrets into widget scripts. Values are used only for this request and never stored.
            </p>
          </DialogHeader>

          <div className="grid gap-4 py-2 text-sm max-h-[60vh] overflow-y-auto pr-1">
            {/* ── Vault variables ── */}
            <div className="space-y-2">
              {(() => {
                // Keys detected from scripts (required)
                const scriptKeys = currentDashboard?.widget_scripts
                  ? [...JSON.stringify(currentDashboard.widget_scripts)
                      .matchAll(/ctx\.env\(\s*['"]([^'"]+)['"]\s*\)/g)]
                      .map((m) => m[1])
                  : [];
                const requiredKeys = new Set(scriptKeys);

                const vaultKeys = vaults.map((v) => v.key ?? v.name ?? v);
                // Keys needed by scripts but missing from vault
                const missingKeys = [...requiredKeys].filter((k) => !vaultKeys.includes(k));

                return (
                  <>
                    {requiredKeys.size > 0 && (
                      <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
                        <span className="font-semibold">Scripts require:</span>{' '}
                        {[...requiredKeys].map((k) => (
                          <code key={k} className="bg-amber-500/10 px-1 rounded mr-1">{k}</code>
                        ))}
                        {missingKeys.length > 0 && (
                          <span className="block mt-1 text-destructive">
                            Not in Vault: {missingKeys.join(', ')} — <Link to="/settings/vault" className="underline">add it</Link>
                          </span>
                        )}
                      </div>
                    )}

                    <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Select Vault Variables to Inject
                    </Label>

                    {vaults.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">
                        No vault variables found.{' '}
                        <Link to="/settings/vault" className="underline text-primary">Add one in Settings → Vault</Link>
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                        {vaults.map((v) => {
                          const key = v.key ?? v.name ?? v;
                          const selected = selectedVaultKeys.has(key);
                          const required = requiredKeys.has(key);
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setSelectedVaultKeys((prev) => {
                                const next = new Set(prev);
                                selected ? next.delete(key) : next.add(key);
                                return next;
                              })}
                              className={cn(
                                'flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs text-left transition-colors',
                                selected
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-border bg-muted/30 text-foreground hover:bg-muted/60'
                              )}
                            >
                              <span className={cn('h-2 w-2 rounded-full shrink-0', selected ? 'bg-primary' : 'bg-muted-foreground/30')} />
                              <span className="font-mono truncate">{key}</span>
                              {required && <span className="ml-auto text-[9px] text-amber-600 font-semibold shrink-0">required</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* ── SQL Database (optional) ── */}
            {hasSQLQueries && (
              <div className="space-y-2 border-t pt-4">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  SQL Database (required for this dashboard)
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Type</Label>
                    <select className="border rounded px-2 py-1 text-xs bg-background"
                      value={creds.source_type} onChange={(e) => setCreds((c) => ({ ...c, source_type: e.target.value }))}>
                      <option value="postgres">PostgreSQL</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Port</Label>
                    <Input className="h-7 text-xs" type="number" value={creds.port}
                      onChange={(e) => setCreds((c) => ({ ...c, port: e.target.value }))} />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">Host</Label>
                  <Input className="h-7 text-xs" placeholder="db.example.com" value={creds.host}
                    onChange={(e) => setCreds((c) => ({ ...c, host: e.target.value }))} />
                </div>
                <div className="flex flex-col gap-1">
                  <Label className="text-xs">Database</Label>
                  <Input className="h-7 text-xs" value={creds.database}
                    onChange={(e) => setCreds((c) => ({ ...c, database: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Username</Label>
                    <Input className="h-7 text-xs" value={creds.username}
                      onChange={(e) => setCreds((c) => ({ ...c, username: e.target.value }))} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Password</Label>
                    <Input className="h-7 text-xs" type="password" value={creds.password}
                      onChange={(e) => setCreds((c) => ({ ...c, password: e.target.value }))} />
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConnectOpen(false)}>Cancel</Button>
            <Button onClick={handleRun} disabled={runLoading || (hasSQLQueries && (!creds.host || !creds.database))}>
              {runLoading ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Running…</> : 'Run Dashboard'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PulseDashboard;
