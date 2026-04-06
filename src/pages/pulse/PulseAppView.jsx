/**
 * PulseAppView — renders a generated Pulse App using the AppRenderer.
 * Shows version history with restore, a QA score badge, and a refine panel.
 */
import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchApp, fetchAppVersions } from '@/redux/slices/pulseAppsSlice';
import AppRenderer from '@/components/pulse/app-renderer/AppRenderer';
import { useAppVersions } from '@/hooks/useAppVersions';
import { refineAppSSE } from '@/services/pulseAppApiService';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  History,
  Layers,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

const QABadge = ({ score }) => {
  if (score == null) return null;
  const color =
    score >= 85
      ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30'
      : score >= 70
      ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
      : 'bg-rose-500/15 text-rose-600 border-rose-500/30';
  return (
    <Badge variant="outline" className={`text-xs font-medium ${color}`}>
      QA {score}
    </Badge>
  );
};

const PulseAppView = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { currentApp, currentLoading, currentError } = useSelector((s) => s.pulseApps);

  const { versions, versionsLoading, fetchVersions, handleVersionChange, handleRestore } =
    useAppVersions(id);

  const [selectedVersion, setSelectedVersion] = useState(null);
  const [previewApp, setPreviewApp] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState('');

  // Refine panel state
  const [refineOpen, setRefineOpen] = useState(false);
  const [refinePrompt, setRefinePrompt] = useState('');
  const [refineRunning, setRefineRunning] = useState(false);
  const [refineMessages, setRefineMessages] = useState([]);
  const [refineDone, setRefineDone] = useState(false);
  const refineCtrlRef = useRef(null);

  useEffect(() => {
    if (id) {
      dispatch(fetchApp(id));
      fetchVersions();
    }
  }, [id, dispatch, fetchVersions]);

  const onVersionSelect = useCallback(
    async (vNum) => {
      const num = Number(vNum);
      setSelectedVersion(num);
      setRestoreMsg('');
      const ver = await handleVersionChange(num);
      if (ver?.app_spec) {
        setPreviewApp({ ...currentApp, app_spec: ver.app_spec });
      }
    },
    [handleVersionChange, currentApp]
  );

  const onRestore = useCallback(async () => {
    if (!selectedVersion) return;
    setRestoring(true);
    setRestoreMsg('');
    const result = await handleRestore(selectedVersion);
    setRestoring(false);
    if (result) {
      setRestoreMsg(`Version ${selectedVersion} restored successfully.`);
      dispatch(fetchApp(id));
      dispatch(fetchAppVersions(id));
      setPreviewApp(null);
      setSelectedVersion(null);
    } else {
      setRestoreMsg('Restore failed. Please try again.');
    }
  }, [selectedVersion, handleRestore, dispatch, id]);

  const onRefineSubmit = useCallback(() => {
    if (!refinePrompt.trim() || refineRunning) return;
    setRefineRunning(true);
    setRefineMessages([]);
    setRefineDone(false);

    refineCtrlRef.current = refineAppSSE(id, { prompt: refinePrompt }, (type, data) => {
      if (type === 'refine_applied' || type === 'done') {
        setRefineRunning(false);
        setRefineDone(true);
        dispatch(fetchApp(id));
        dispatch(fetchAppVersions(id));
        fetchVersions();
      } else if (type === 'error') {
        setRefineRunning(false);
        setRefineMessages((prev) => [...prev, `Error: ${data?.error ?? 'unknown'}`]);
      } else if (data?.message) {
        setRefineMessages((prev) => [...prev, data.message]);
      }
    });
  }, [refinePrompt, refineRunning, id, dispatch, fetchVersions]);

  const onRefineCancel = useCallback(() => {
    refineCtrlRef.current?.abort();
    setRefineRunning(false);
  }, []);

  if (currentLoading) {
    return (
      <div className="space-y-4 px-4 py-6 lg:px-8">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-64" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (currentError) {
    return (
      <div className="px-4 py-6 lg:px-8">
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {String(currentError)}
        </div>
      </div>
    );
  }

  if (!currentApp) return null;

  const qaScore = currentApp.qa_score;
  const createdAt = currentApp.created_at
    ? new Date(currentApp.created_at).toLocaleString()
    : '—';
  const displayApp = previewApp ?? currentApp;

  return (
    <section className="min-h-screen px-4 py-6 lg:px-8 space-y-5">
      {/* Navigation + meta */}
      <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <Link to="/pulse-apps">
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 -ml-2 mb-1">
              <ArrowLeft className="h-3.5 w-3.5" />
              All Apps
            </Button>
          </Link>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {currentApp.title ?? 'Untitled App'}
            </h1>
            <QABadge score={qaScore} />
            {currentApp.status && (
              <Badge variant="secondary" className="text-xs">
                {currentApp.status}
              </Badge>
            )}
          </div>
          {currentApp.description && (
            <p className="text-sm text-muted-foreground">{currentApp.description}</p>
          )}
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {createdAt}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Version picker */}
          {!versionsLoading && versions.length > 0 && (
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
              <Select
                value={selectedVersion ? String(selectedVersion) : ''}
                onValueChange={onVersionSelect}
              >
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue placeholder="Select version" />
                </SelectTrigger>
                <SelectContent>
                  {versions.map((v) => (
                    <SelectItem key={v.version_number} value={String(v.version_number)} className="text-xs">
                      v{v.version_number}
                      {v.created_at
                        ? ` — ${new Date(v.created_at).toLocaleDateString()}`
                        : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedVersion && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 text-xs"
                  disabled={restoring}
                  onClick={onRestore}
                >
                  {restoring ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3 w-3" />
                  )}
                  Restore
                </Button>
              )}
            </div>
          )}
          {versionsLoading && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <History className="h-3.5 w-3.5 animate-pulse" />
              Loading versions…
            </div>
          )}

          {/* Refine button */}
          <Button
            size="sm"
            variant="secondary"
            className="h-8 gap-1 text-xs"
            onClick={() => setRefineOpen((o) => !o)}
          >
            <Sparkles className="h-3 w-3" />
            Refine
          </Button>
        </div>
      </div>

      {/* Restore feedback */}
      {restoreMsg && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm ${
            restoreMsg.includes('success')
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {restoreMsg.includes('success') ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {restoreMsg}
        </div>
      )}

      {/* Refine panel */}
      {refineOpen && (
        <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="h-4 w-4 text-primary" />
            Refine App
          </div>
          <Textarea
            placeholder="Describe the changes you want…"
            rows={3}
            className="text-sm resize-none"
            value={refinePrompt}
            onChange={(e) => setRefinePrompt(e.target.value)}
            disabled={refineRunning}
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-8 gap-1 text-xs"
              disabled={refineRunning || !refinePrompt.trim()}
              onClick={onRefineSubmit}
            >
              {refineRunning ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              {refineRunning ? 'Refining…' : 'Apply Refinement'}
            </Button>
            {refineRunning && (
              <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={onRefineCancel}>
                Cancel
              </Button>
            )}
            {refineDone && (
              <span className="flex items-center gap-1 text-xs text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Refinement applied
              </span>
            )}
          </div>
          {refineMessages.length > 0 && (
            <ul className="space-y-0.5 text-xs text-muted-foreground max-h-32 overflow-y-auto">
              {refineMessages.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* App renderer */}
      <AppRenderer app={displayApp} appId={id} />
    </section>
  );
};

export default PulseAppView;

