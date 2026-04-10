/**
 * PulseAppGenerate — split-pane page to generate a new Pulse App via SSE.
 * Left: form. Right: agent chat stream using the same ChatMessageItem as the agent chat page.
 */
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  startGeneration,
  addGenerationProgress,
  generationDone,
  generationError,
  resetGeneration,
  generationPaused,
} from '@/redux/slices/pulseAppsSlice';
import { generateAppSSE } from '@/services/pulseAppApiService';
import apiClient from '@/lib/apiClient';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowLeft, Sparkles, StopCircle, CheckCircle2, Loader2, Bot, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { ChatMessageItem } from '@/components/chat/ChatMessageItem';
import { CredentialCard } from '@/components/pulse/CredentialCard';
import { createSpecStreamCompiler } from '@json-render/core';
import LiveDashboardStream from '@/components/pulse/live-builder/LiveDashboardStream';
import useLiveDashboardData from '@/hooks/useLiveDashboardData';

// Human-readable label per action key
const ACTION_LABEL = {
  orchestrator_start:  'Orchestrator',
  orchestrator_done:   'Orchestrator',
  architect_start:     'Architect',
  architect_done:      'Architect',
  data_agent_start:    'Data Agent',
  data_agent_done:     'Data Agent',
  validate_sources_start: 'Data Validator',
  validate_sources_done:  'Data Validator',
  provision_start:     'Provisioner',
  provision_done:      'Provisioner',
  backend_dev_start:   'Backend Dev',
  backend_dev_done:    'Backend Dev',
  designer_start:      'Designer',
  designer_done:       'Designer',
  frontend_dev_start:  'Frontend Dev',
  frontend_dev_done:   'Frontend Dev',
  qa_start:            'QA',
  qa_done:             'QA',
};

// Convert raw redux progress events into ChatMessageItem-compatible message objects
function eventsToMessages(events, userPrompt) {
  const msgs = [];
  if (userPrompt) {
    msgs.push({ id: '__prompt', sender: 'user', role: 'user', data: userPrompt });
  }
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'error') {
      msgs.push({ id: i, sender: 'agent', role: 'assistant', data: ev.message ?? ev.error ?? 'Error', error: true });
    } else if (ev.type === 'done') {
      msgs.push({ id: i, sender: 'agent', role: 'assistant', data: 'App generation finished successfully!' });
    } else if (ev.type === 'progress' && ev.action) {
      const label = ACTION_LABEL[ev.action] ?? 'Pipeline';
      const text = ev.message ?? ev.action;
      msgs.push({ id: i, sender: 'agent', role: 'assistant', data: `**${label}** — ${text}` });
    } else if (ev.type === 'needs_credentials') {
      // Emit a special card message — rendered as CredentialCard, not ChatMessageItem
      msgs.push({ id: i, type: 'credential_card', credentials: ev.credentials ?? [] });
    }
  }
  return msgs;
}

const PulseAppGenerate = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  useAuth();

  const { generationStatus, generationProgress, generationAppId, generationQAScore, generationIterations } =
    useSelector((s) => s.pulseApps);
  const authToken = useSelector((s) => s.auth?.token);

  const [prompt, setPrompt] = useState('');
  const [submittedPrompt, setSubmittedPrompt] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const ctrlRef = useRef(null);

  // Live-preview state for the SpecStream panel
  const [liveSpec, setLiveSpec] = useState(null);
  const [isSpecStreaming, setIsSpecStreaming] = useState(false);
  const specCompilerRef = useRef(null);

  /** Tracks whether the credential card has already been submitted (disables it on retry). */
  const [credCardSubmitted, setCredCardSubmitted] = useState(false);

  // Hydrate live preview widgets with real data after generation completes
  useLiveDashboardData(generationAppId, liveSpec, null);

  const [providers, setProviders] = useState([]);
  const [providerToModels, setProviderToModels] = useState({});

  useEffect(() => {
    let mounted = true;
    apiClient.get('/api/v1/search/discovery/models')
      .then((res) => {
        const data = res?.data?.data || {};
        const names = Object.keys(data);
        const mapping = {};
        names.forEach((p) => {
          const list = data[p] || [];
          const first = list[0];
          mapping[p] = Array.isArray(first?.models) ? first.models : [];
        });
        if (mounted) { setProviders(names); setProviderToModels(mapping); }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  const models = useMemo(() => (provider ? providerToModels[provider] || [] : []), [provider, providerToModels]);

  const isGenerating = generationStatus === 'generating';
  const isDone = generationStatus === 'done';

  // Derive message list from progress events for ChatMessageItem rendering
  const messages = useMemo(
    () => eventsToMessages(generationProgress, submittedPrompt),
    [generationProgress, submittedPrompt]
  );

  const chatEndRef = useRef(null);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleGenerate = useCallback((secretsOverride = null) => {
    if (!prompt.trim() || isGenerating) return;

    const trimmed = prompt.trim();
    dispatch(resetGeneration());
    dispatch(startGeneration());
    setSubmittedPrompt(trimmed);
    setCredCardSubmitted(false);

    // Reset live-preview state for this generation run
    specCompilerRef.current = createSpecStreamCompiler({});
    setLiveSpec(null);
    setIsSpecStreaming(false);

    const payload = {
      prompt: trimmed,
      provider: provider || undefined,
      model: model || undefined,
      ...(secretsOverride && Object.keys(secretsOverride).length > 0 ? { secrets: secretsOverride } : {}),
    };

    ctrlRef.current = generateAppSSE(
      payload,
      (type, data) => {
        if (type === 'progress') {
          dispatch(addGenerationProgress({ type: 'progress', ...data }));
        } else if (type === 'done') {
          dispatch(addGenerationProgress({ type: 'done' }));
          dispatch(generationDone(data));
          setIsSpecStreaming(false);
        } else if (type === 'error') {
          dispatch(addGenerationProgress({ type: 'error', message: data?.error ?? String(data) }));
          dispatch(generationError(data));
          setIsSpecStreaming(false);
        } else if (type === 'needs_credentials') {
          const creds = Array.isArray(data) ? data : data?.required ?? [];
          dispatch(addGenerationProgress({ type: 'needs_credentials', credentials: creds }));
          // Exit 'generating' state so CredentialCard inputs are editable
          dispatch(generationPaused());
        } else if (type === 'specstream_chunk') {
          if (specCompilerRef.current) {
            const { result } = specCompilerRef.current.push(JSON.stringify(data) + '\n');
            if (result) setLiveSpec({ ...result });
            setIsSpecStreaming(true);
          }
        } else if (type === 'patches_done') {
          setIsSpecStreaming(false);
        }
        // agent_chunk events are intentionally ignored — all agents output JSON, not human text
      },
      authToken
    );
  }, [prompt, provider, model, isGenerating, dispatch, authToken]);

  const handleCredentialCardSubmit = useCallback((secrets) => {
    setCredCardSubmitted(true);
    handleGenerate(secrets);
  }, [handleGenerate]);

  const handleStop = () => {
    ctrlRef.current?.abort();
    dispatch(addGenerationProgress({ type: 'error', message: 'Generation cancelled by user.' }));
    dispatch(generationError({ error: 'Generation cancelled by user.' }));
  };

  const handleViewApp = () => {
    if (generationAppId) navigate(`/pulse-apps/${generationAppId}`);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Top bar */}
      <header className="flex items-center gap-3 px-4 py-2 border-b border-border bg-background shrink-0">
        <Link to="/pulse-apps">
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-sm font-semibold leading-none">Generate an App</h1>
          <p className="text-xs text-muted-foreground mt-0.5">7-agent AI pipeline</p>
        </div>
        {isDone && generationAppId && (
          <Button size="sm" variant="outline" className="ml-auto gap-1.5" onClick={handleViewApp}>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            View App
          </Button>
        )}
      </header>

      {/* Split pane */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── Left: form (top, shrink-0) + chat stream (bottom, scrollable) ── */}
        <div className="w-[400px] shrink-0 flex flex-col border-r border-border bg-background">
          <div className="p-5 space-y-4 shrink-0">
            <div className="space-y-1.5">
              <Label htmlFor="prompt">What do you want to build?</Label>
              <Textarea
                id="prompt"
                placeholder="e.g. A real-time sales dashboard showing revenue by region, top 10 products this month, and agent activity feed using our PostgreSQL database."
                rows={6}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={isGenerating}
                className="resize-none text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Provider (optional)</Label>
                <Select
                  value={provider}
                  onValueChange={(val) => { setProvider(val); setModel(''); }}
                  disabled={isGenerating}
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Auto" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p} value={p}>{p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Model (optional)</Label>
                <Select
                  value={model}
                  onValueChange={setModel}
                  disabled={isGenerating || !provider}
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder={provider ? 'Select model' : '—'} />
                  </SelectTrigger>
                  <SelectContent>
                    {models.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex gap-2">
              {!isGenerating ? (
                <Button onClick={() => handleGenerate()} disabled={!prompt.trim()} className="flex-1 gap-2">
                  <Sparkles className="h-4 w-4" />
                  Generate
                </Button>
              ) : (
                <Button variant="destructive" onClick={handleStop} className="flex-1 gap-2">
                  <StopCircle className="h-4 w-4" />
                  Stop
                </Button>
              )}
            </div>

            {isDone && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 space-y-2.5">
                <div className="flex flex-wrap gap-2 items-center">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="text-sm font-medium text-emerald-700">Generation complete!</span>
                  {generationQAScore != null && (
                    <Badge variant="outline" className="text-xs ml-auto">QA {generationQAScore}</Badge>
                  )}
                  {generationIterations > 0 && (
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      {generationIterations} iteration{generationIterations !== 1 ? 's' : ''}
                    </Badge>
                  )}
                </div>
                {generationAppId && (
                  <Button className="w-full gap-2" onClick={handleViewApp}>
                    <ExternalLink className="h-4 w-4" />
                    Open App
                  </Button>
                )}
              </div>
            )}


          </div>
          {/* </form zone> */}

          {/* Chat stream: agent progress updates */}
          <div className="flex-1 overflow-y-auto border-t border-border px-4 py-4 space-y-2">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                  <Bot className="h-5 w-5 text-muted-foreground/50" />
                </div>
                <p className="text-xs text-muted-foreground max-w-[200px]">
                  Agent progress will stream here in real-time.
                </p>
              </div>
            ) : (
              messages.map((msg) =>
                msg.type === 'credential_card' ? (
                  <div key={msg.id} className="flex justify-start w-full">
                    <CredentialCard
                      credentials={msg.credentials}
                      disabled={isGenerating}
                      onSubmit={handleCredentialCardSubmit}
                    />
                  </div>
                ) : (
                  <ChatMessageItem
                    key={msg.id}
                    message={msg}
                    isStreaming={false}
                    showActions={false}
                  />
                )
              )
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* ── Right: live dashboard preview ── */}
        <LiveDashboardStream
          spec={liveSpec}
          isStreaming={isSpecStreaming}
        />
      </div>
    </div>
  );
};

export default PulseAppGenerate;
