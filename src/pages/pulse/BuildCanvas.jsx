/**
 * BuildCanvas — split-pane builder for Pulse Apps (Phase 6).
 * Left: chat thread + prompt input.
 * Right: AppRenderer live preview with html2canvas capture.
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import html2canvas from 'html2canvas';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import {
  startGeneration,
  addGenerationProgress,
  generationDone,
  generationError,
  resetGeneration,
  addScreenshotEvent,
  updateLastScreenshotResult,
  appendSuggestionToLastScreenshot,
} from '@/redux/slices/pulseAppsSlice';
import { generateAppSSE } from '@/services/pulseAppApiService';
import { API_ENDPOINTS } from '@/constants';
import apiClient from '@/lib/apiClient';
import { AppRenderer } from '@/components/pulse/app-renderer/AppRenderer';
import ScreenshotPreview from '@/components/pulse/app-widgets/ScreenshotPreview';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sparkles, StopCircle, Send, ArrowLeft,
  CheckCircle2, XCircle, Loader2, Camera, ExternalLink,
} from 'lucide-react';

// ── Progress item ──────────────────────────────────────────────────────────────
const AGENT_LABELS = {
  orchestrator: 'Orchestrating plan',
  architect: 'Designing architecture',
  data: 'Enriching data sources',
  provisioner: 'Provisioning schema',
  backend_dev: 'Refining backend queries',
  designer: 'Styling components',
  frontend_dev: 'Generating frontend code',
  qa: 'Quality assurance',
};

const ProgressItem = ({ event }) => {
  const isError = event.type === 'error';
  const isDone = event.type === 'done';
  const label = event.agent
    ? (AGENT_LABELS[event.agent] ?? event.agent)
    : (event.message ?? event.status ?? JSON.stringify(event));

  return (
    <div className="flex items-start gap-2 text-sm py-1">
      {isError ? (
        <XCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
      ) : isDone ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
      ) : (
        <Loader2 className="h-4 w-4 text-primary mt-0.5 shrink-0 animate-spin" />
      )}
      <span className={isError ? 'text-destructive' : isDone ? 'text-emerald-600' : 'text-foreground'}>
        {label}
      </span>
    </div>
  );
};

// ── AI suggestion bubble ───────────────────────────────────────────────────────
const SuggestionBubble = ({ text }) => (
  <div className="flex items-start gap-2 mt-2">
    <div className="h-6 w-6 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
      <Sparkles className="h-3 w-3 text-amber-600" />
    </div>
    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-sm text-amber-900 max-w-xs">
      {text}
    </div>
  </div>
);

// ── Main component ─────────────────────────────────────────────────────────────
const BuildCanvas = () => {
  const { id: appId } = useParams();
  const navigate = useNavigate();
  const reduxDispatch = useDispatch();
  const { generationStatus, generationProgress, currentApp, screenshotEvents } = useSelector((s) => s.pulseApps);
  const authToken = useSelector((s) => s.auth?.token);

  const [prompt, setPrompt] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [previewApp, setPreviewApp] = useState(null);
  const [provisionedId, setProvisionedId] = useState(appId ?? null);
  const [chatEvents, setChatEvents] = useState([]);

  const abortRef = useRef(null);
  const previewRef = useRef(null);
  const chatEndRef = useRef(null);
  const captureTimerRef = useRef(null);

  const isRunning = generationStatus === 'running';
  const isDone = generationStatus === 'done';

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [generationProgress, chatEvents, screenshotEvents]);

  // Cleanup on unmount
  useEffect(() => () => {
    abortRef.current?.abort();
    if (captureTimerRef.current) clearTimeout(captureTimerRef.current);
  }, []);

  // ── POST preview screenshot to AppPreviewAgent ───────────────────────────
  const triggerPreviewFeedback = useCallback(async (base64, stage) => {
    const targetId = provisionedId ?? 'preview';
    try {
      const res = await apiClient.post(API_ENDPOINTS.PULSE_APPS.PREVIEW_SCREENSHOT(targetId), {
        screenshot: base64,
        prompt: prompt,
        stage,
      });
      const { observations, suggestions, score } = res.data;
      reduxDispatch(updateLastScreenshotResult({ observations, suggestions, score }));
    } catch {
      // preview feedback failure is non-critical
    }
  }, [provisionedId, prompt, reduxDispatch]);

  // ── Capture preview after ui_config_draft ─────────────────────────────────
  const capturePreview = useCallback(async (stage = 'draft') => {
    if (!previewRef.current) return;
    try {
      const canvas = await html2canvas(previewRef.current, { scale: 0.5, useCORS: true, logging: false });
      const base64 = canvas.toDataURL('image/png').split(',')[1];
      reduxDispatch(addScreenshotEvent({ data: base64, stage, score: null, observations: '', suggestions: [] }));
      // Kick off async AI review
      triggerPreviewFeedback(base64, stage);
    } catch {
      // capture failed silently — not critical
    }
  }, [reduxDispatch, triggerPreviewFeedback]);

  const scheduledCapture = useCallback((stage) => {
    if (captureTimerRef.current) clearTimeout(captureTimerRef.current);
    captureTimerRef.current = setTimeout(() => capturePreview(stage), 600);
  }, [capturePreview]);

  // ── SSE event handler ─────────────────────────────────────────────────────
  const handleSSEEvent = useCallback((eventType, data) => {
    switch (eventType) {
      case 'ui_config_draft':
        try {
          const draft = typeof data === 'string' ? JSON.parse(data) : data;
          setPreviewApp((prev) => ({ ...(prev ?? {}), ui_config: draft }));
          scheduledCapture('draft');
        } catch { /* ignore parse error */ }
        break;
      case 'app_screenshot':
        reduxDispatch(addScreenshotEvent({ ...(data ?? {}), suggestions: [] }));
        triggerPreviewFeedback(data?.data, data?.stage ?? 'draft');
        break;
      case 'preview_suggestion':
        reduxDispatch(appendSuggestionToLastScreenshot(data?.text ?? String(data)));
        setChatEvents((prev) => [...prev, { type: 'suggestion', text: data?.text ?? String(data) }]);
        break;
      case 'refine_applied':
        // handled at AppRenderer level via highlightedComponentIds prop (future)
        break;
      case 'app_provisioned':
        if (data?.app_id) setProvisionedId(data.app_id);
        break;
      case 'app_active':
        if (data) setPreviewApp(data);
        capturePreview('live');
        break;
      default:
        break;
    }
  }, [scheduledCapture, capturePreview, reduxDispatch, triggerPreviewFeedback]);

  // ── Start generation ─────────────────────────────────────────────────────
  const handleGenerate = useCallback(() => {
    if (!prompt.trim() || isRunning) return;

    reduxDispatch(resetGeneration());
    setChatEvents([]);
    setPreviewApp(null);

    const payload = { prompt: prompt.trim() };
    if (provider.trim()) payload.provider = provider.trim();
    if (model.trim()) payload.model = model.trim();
    if (provisionedId) payload.app_id = provisionedId;

    reduxDispatch(startGeneration());

    const controller = generateAppSSE(payload, (eventType, data) => {
      reduxDispatch(addGenerationProgress({ type: eventType, ...(typeof data === 'object' ? data : { message: String(data) }) }));
      handleSSEEvent(eventType, data);

      if (eventType === 'app_active') {
        reduxDispatch(generationDone({ appId: data?.id ?? provisionedId }));
      }
      if (eventType === 'error') {
        reduxDispatch(generationError(String(data)));
      }
    }, authToken);

    abortRef.current = controller;
  }, [prompt, provider, model, isRunning, provisionedId, reduxDispatch, handleSSEEvent, authToken]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    reduxDispatch(generationError('Stopped by user'));
  }, [reduxDispatch]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleGenerate();
    }
  }, [handleGenerate]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Top bar */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-border bg-background shrink-0">
        <div className="flex items-center gap-3">
          <Link to="/pulse-apps">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <span className="text-sm font-semibold">Build Canvas</span>
          {provisionedId && (
            <Badge variant="secondary" className="text-xs">{provisionedId}</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {provisionedId && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/pulse-apps/${provisionedId}`)}>
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              Open App
            </Button>
          )}
        </div>
      </header>

      {/* Main panel group */}
      <PanelGroup direction="horizontal" className="flex-1 overflow-hidden">
        {/* Left — chat + prompt */}
        <Panel defaultSize={35} minSize={25} maxSize={50} className="flex flex-col overflow-hidden border-r border-border">
          {/* Chat thread */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
            {generationProgress.length === 0 && chatEvents.length === 0 && screenshotEvents.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                <Sparkles className="h-8 w-8 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground max-w-[200px]">
                  Describe your app and hit Generate to start building.
                </p>
              </div>
            )}

            {/* Generation progress events */}
            {generationProgress.map((ev, i) => (
              <ProgressItem key={i} event={ev} />
            ))}

            {/* Screenshots inline */}
            {screenshotEvents.map((s) => (
              <ScreenshotPreview
                key={s.id}
                data={s.data}
                stage={s.stage}
                score={s.score}
                observations={s.observations}
                suggestions={s.suggestions ?? []}
                captionLabel={`Stage: ${s.stage}`}
                isReviewing={s.score == null && !s.observations}
              />
            ))}

            {/* AI suggestion bubbles */}
            {chatEvents.filter((e) => e.type === 'suggestion').map((e, i) => (
              <SuggestionBubble key={i} text={e.text} />
            ))}

            <div ref={chatEndRef} />
          </div>

          {/* Prompt input */}
          <div className="shrink-0 border-t border-border p-3 space-y-2 bg-background">
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe your app... (⌘+Enter to generate)"
              className="min-h-[80px] resize-none text-sm"
              disabled={isRunning}
            />
            <div className="flex items-center gap-2">
              {!isRunning ? (
                <Button
                  onClick={handleGenerate}
                  disabled={!prompt.trim()}
                  size="sm"
                  className="flex-1"
                >
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                  Generate
                </Button>
              ) : (
                <Button
                  onClick={handleStop}
                  size="sm"
                  variant="destructive"
                  className="flex-1"
                >
                  <StopCircle className="h-3.5 w-3.5 mr-1.5" />
                  Stop
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => capturePreview('manual')}
                disabled={!previewRef.current}
                title="Capture screenshot"
              >
                <Camera className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Panel>

        <PanelResizeHandle className="w-1.5 bg-border hover:bg-primary/30 transition-colors cursor-col-resize" />

        {/* Right — live preview */}
        <Panel defaultSize={65} className="overflow-hidden bg-muted/20">
          {previewApp ? (
            <div className="h-full overflow-y-auto p-4">
              <AppRenderer ref={previewRef} app={previewApp} appId={provisionedId ?? 'preview'} />
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center gap-4 text-muted-foreground">
              {isRunning ? (
                <>
                  <Skeleton className="h-48 w-3/4 rounded-xl" />
                  <Skeleton className="h-24 w-2/3 rounded-xl" />
                  <p className="text-sm">Building preview…</p>
                </>
              ) : (
                <>
                  <Sparkles className="h-12 w-12 opacity-20" />
                  <p className="text-sm">Preview will appear here</p>
                </>
              )}
            </div>
          )}
        </Panel>
      </PanelGroup>
    </div>
  );
};

export default BuildCanvas;
