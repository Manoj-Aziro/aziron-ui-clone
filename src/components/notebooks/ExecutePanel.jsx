import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Play, Loader2, StopCircle, Save, Plus, Eye, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { buildNotebookStreamUrl, getNotebookContent, updateNotebookContent } from '@/services/apiService';
import { Streamdown } from 'streamdown';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';
import AnsiToHtml from 'ansi-to-html';
import { NotebookPanelRenderer } from './NotebookPanelRenderer';

const ansiConverter = new AnsiToHtml({ escapeXML: true });

const PLACEHOLDER = `# Python script
# Write your code here and click Run

print("Hello, Aziron!")
`;

/** Minimal code editor textarea with tab-key support */
function CodeEditor({ value, onChange, disabled }) {
  const ref = useRef(null);

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = ref.current;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = value.substring(0, start) + '  ' + value.substring(end);
      onChange(next);
      // Restore caret after state update
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      spellCheck={false}
      className="w-full h-full resize-none bg-zinc-950 text-zinc-100 font-mono text-xs leading-relaxed p-3 outline-none border-0 disabled:opacity-60"
      style={{ tabSize: 2 }}
    />
  );
}

export function ExecutePanel({ notebook, token, onRunComplete, onNewScript }) {
  const [code, setCode] = useState(PLACEHOLDER);
  const [loadingCode, setLoadingCode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runName, setRunName] = useState('');
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [panels, setPanels] = useState([]);
  const [result, setResult] = useState(null);
  const [previewMode, setPreviewMode] = useState(false);
  const esRef = useRef(null);
  const logsEndRef = useRef(null);

  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme === 'dark' ? 'dracula' : 'github-light';

  // Memoise the markdown string so Streamdown doesn't re-render on every keystroke
  const previewMarkdown = useMemo(() => `\`\`\`python\n${code}\n\`\`\``, [code]);

  // Auto-scroll logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Load notebook content when selection changes
  useEffect(() => {
    if (!notebook) {
      setCode(PLACEHOLDER);
      return;
    }
    setLoadingCode(true);
    getNotebookContent(notebook.name)
      .then((res) => {
        const raw = res.data?.content ?? '';
        // If the stored content is raw .ipynb JSON, convert it to Python for display.
        try {
          const maybe = JSON.parse(raw);
          if (Array.isArray(maybe?.cells)) {
            const parts = [];
            for (const cell of maybe.cells) {
              const src = Array.isArray(cell.source) ? cell.source.join('') : (cell.source || '');
              const trimmed = src.trimEnd();
              if (!trimmed) continue;
              if (cell.cell_type === 'markdown') {
                parts.push(trimmed.split('\n').map(l => `# ${l}`).join('\n'));
              } else {
                parts.push(trimmed);
              }
            }
            setCode(parts.join('\n\n# ────────────────────────────────────────\n\n') || '# (empty notebook)');
            return;
          }
        } catch { /* not JSON */ }
        setCode(raw);
      })
      .catch(() => toast.error('Failed to load notebook content'))
      .finally(() => setLoadingCode(false));
  }, [notebook?.name]);

  // Auto-populate run_name
  useEffect(() => {
    if (notebook?.name) {
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      setRunName(`${notebook.name}_${ts}`);
    }
  }, [notebook?.name]);

  const handleSave = useCallback(async () => {
    if (!notebook) return;
    setSaving(true);
    try {
      await updateNotebookContent(notebook.name, code);
      toast.success('Saved');
    } catch {
      toast.error('Save failed');
    } finally {
      setSaving(false);
    }
  }, [notebook, code]);

  const handleStop = () => {
    esRef.current?.close();
    esRef.current = null;
    setRunning(false);
    setLogs((l) => [...l, '— Stopped —']);
  };

  const handleRun = useCallback(async () => {
    if (!notebook) return;
    // Auto-save first so the server runs latest code
    try {
      await updateNotebookContent(notebook.name, code);
    } catch {
      toast.error('Failed to save before running');
      return;
    }

    const rn = runName.trim() ||
      `${notebook.name}_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
    setRunName(rn);
    setLogs([]);
    setResult(null);
    setPanels([]);
    setRunning(true);

    const url = buildNotebookStreamUrl({
      name: notebook.name,
      run_name: rn,
      parameters: {},
      timeout_seconds: 120,
      token,
    });

    const es = new EventSource(url);
    esRef.current = es;

    es.addEventListener('log', (e) => setLogs((l) => [...l, e.data]));

    es.addEventListener('panel', (e) => {
      try {
        const p = JSON.parse(e.data);
        setPanels((prev) => [...prev, p]);
      } catch { /* ignore malformed panel events */ }
    });

    es.addEventListener('done', (e) => {
      try {
        const data = JSON.parse(e.data);
        setResult(data);
        if (Array.isArray(data.panels) && data.panels.length > 0) {
          setPanels(data.panels);
        }
        onRunComplete?.();
        toast.success(`Run "${rn}" — ${data.status}`);
      } catch {
        toast.success('Run complete');
      }
      setRunning(false);
      es.close();
      esRef.current = null;
    });

    es.addEventListener('error', (e) => {
      const msg = e.data || 'Stream error';
      setLogs((l) => [...l, `ERROR: ${msg}`]);
      toast.error(`Run failed: ${msg}`);
      setRunning(false);
      es.close();
      esRef.current = null;
    });

    es.onerror = () => {
      if (esRef.current) {
        setLogs((l) => [...l, 'Connection lost']);
        setRunning(false);
        es.close();
        esRef.current = null;
      }
    };
  }, [notebook, code, runName, token, onRunComplete]);

  // Empty state
  if (!notebook) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
        <p className="text-sm">Select a notebook from the list, or create a new one.</p>
        {onNewScript && (
          <Button size="sm" variant="outline" onClick={onNewScript} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" /> New Script
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b shrink-0 bg-background">
        <span className="text-xs font-medium truncate flex-1">{notebook.name}.py</span>

        <Button
          size="sm"
          variant="ghost"
          onClick={handleSave}
          disabled={saving || running}
          className="h-7 gap-1 text-xs"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save
        </Button>

        <Button
          size="sm"
          variant="ghost"
          onClick={() => setPreviewMode((p) => !p)}
          disabled={running}
          className="h-7 gap-1 text-xs"
          title={previewMode ? 'Switch to editor' : 'Preview with syntax highlighting'}
        >
          {previewMode ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {previewMode ? 'Edit' : 'Preview'}
        </Button>

        {running ? (
          <Button size="sm" variant="destructive" onClick={handleStop} className="h-7 gap-1 text-xs">
            <StopCircle className="h-3.5 w-3.5" /> Stop
          </Button>
        ) : (
          <Button size="sm" onClick={handleRun} className="h-7 gap-1 text-xs" disabled={loadingCode}>
            <Play className="h-3.5 w-3.5" /> Run
          </Button>
        )}
      </div>

      {/* Editor pane — upper 60% */}
      <div className="flex-[0_0_60%] min-h-0 border-b overflow-hidden relative">
        {loadingCode && (
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-950 z-10">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
          </div>
        )}
        {previewMode && !running ? (
          <div className="w-full h-full overflow-auto bg-zinc-950 p-3">
            <Streamdown plugins={{ code }} shikiTheme={shikiTheme}>
              {previewMarkdown}
            </Streamdown>
          </div>
        ) : (
          <CodeEditor value={code} onChange={setCode} disabled={running || loadingCode} />
        )}
      </div>

      {/* Terminal pane — lower 40% */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex items-center gap-2 px-3 py-1 border-b shrink-0 bg-zinc-900">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Output</span>
          {result && (
            <Badge
              variant={result.status === 'success' ? 'default' : 'destructive'}
              className="text-[9px] h-4 px-1.5 ml-auto"
            >
              {result.status} {result.duration_seconds != null ? `· ${result.duration_seconds}s` : ''}
            </Badge>
          )}
        </div>
        <div className="flex-1 overflow-y-auto bg-zinc-950 text-zinc-100 font-mono text-xs leading-relaxed p-3">
          {logs.length === 0 && !running && (
            <span className="text-zinc-500">Press Run to execute the script…</span>
          )}
          {running && logs.length === 0 && (
            <span className="flex items-center gap-2 text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Starting…
            </span>
          )}
          {logs.map((line, i) => (
            // eslint-disable-next-line react/no-danger
            <div key={i} dangerouslySetInnerHTML={{ __html: ansiConverter.toHtml(line) }} />
          ))}
          <div ref={logsEndRef} />
        </div>
        {panels.length > 0 && (
          <div className="border-t bg-background overflow-y-auto max-h-96">
            <div className="px-3 py-1 border-b bg-muted/30">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Panels
              </span>
            </div>
            <NotebookPanelRenderer panels={panels} />
          </div>
        )}
      </div>
    </div>
  );
}


