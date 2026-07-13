import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  StopCircle,
  Plus,
  Save,
  FileText,
  Code2,
  Loader2,
  X,
  RotateCcw,
  Pencil,
  Sparkles,
  History,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  updateNotebookContent,
  getNotebookAIModels,
  getNotebookContent,
  kernelExecuteCell,
  kernelShutdown,
  createNotebookRun,
  finalizeNotebookRun,
  listNotebookRunsFiltered,
  listNotebooks,
  getNotebookRunDetail,
} from '@/services/apiService';
import CellAIPrompt from '@/components/notebooks/CellAIPrompt';
import { RunList } from '@/components/notebooks/RunList';
import { ExecutionLogPanel } from '@/components/notebooks/ExecutionLogPanel';
import { NotebookPanelRenderer } from '@/components/notebooks/NotebookPanelRenderer';
import { CodeCellV2 } from '@/components/notebooks/cell/CodeCellV2';
import { MarkdownCellV2 } from '@/components/notebooks/cell/MarkdownCellV2';
import { RunProgressBar } from '@/components/notebooks/RunProgressBar';
import { useNotebookHotkeys } from '@/hooks/useNotebookHotkeys';

// ─── helpers ──────────────────────────────────────────────────────────────────

const uid = () => crypto.randomUUID();
const makeCell = (type = 'code', source = '') => ({ id: uid(), type, source });
const getPerformanceTime = () => performance.now();

const DEFAULT_CELLS = () => [
  makeCell(
    'markdown',
    '# My Notebook\n\nWrite **markdown** here. Click **Edit** to modify this cell.'
  ),
  makeCell('code', '# Python code\nprint("Hello from Aziron Notebooks!")'),
];

const STORAGE_KEY = 'aziron_notebook_cells_v2';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME_KEY = 'aziron_notebook_name_v2';
const OUTPUTS_PREFIX = 'aziron_notebook_outputs_v1:';

const outputsKey = (notebookKey) => `${OUTPUTS_PREFIX}${notebookKey}`;

const loadOutputs = (notebookKey) => {
  try {
    const raw = localStorage.getItem(outputsKey(notebookKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const saveOutputs = (notebookKey, outputs) => {
  try {
    if (!notebookKey) return;
    if (!outputs || Object.keys(outputs).length === 0) {
      localStorage.removeItem(outputsKey(notebookKey));
      return;
    }
    localStorage.setItem(outputsKey(notebookKey), JSON.stringify(outputs));
  } catch {
    /* ignore quota / serialization errors */
  }
};

const loadCells = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CELLS();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CELLS();
  } catch {
    return DEFAULT_CELLS();
  }
};

const saveCells = (cells) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cells));
  } catch {
    /* ignore */
  }
};

// Translate a notebook_runs child row into the cell-output shape consumed by
// CodeCellV2 / CellOutput. Used by run review mode.
function childToOutput(child) {
  if (!child) return null;
  const stdout = child.stdout || '';
  return {
    logs: stdout ? stdout.split('\n') : [],
    status:
      child.status === 'success'
        ? 'success'
        : child.status === 'cancelled'
          ? 'cancelled'
          : child.status === 'running'
            ? 'running'
            : 'error',
    startedAt: null,
    finishedAt: null,
    execCount: null,
    runId: child.id,
    durationSeconds: child.duration_seconds,
  };
}

// ─── AddCellBar ───────────────────────────────────────────────────────────────

function AddCellBar({ onAdd }) {
  return (
    <div className="flex items-center gap-2 py-1 opacity-0 group-hover/wrap:opacity-100 transition-opacity">
      <div className="flex-1 h-px bg-border" />
      <button
        type="button"
        onClick={() => onAdd('code')}
        className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border border-dashed border-zinc-600 text-zinc-500 hover:text-blue-400 hover:border-blue-400 transition-colors"
      >
        <Code2 className="h-3 w-3" /> + Code
      </button>
      <button
        type="button"
        onClick={() => onAdd('markdown')}
        className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border border-dashed border-zinc-600 text-zinc-500 hover:text-green-400 hover:border-green-400 transition-colors"
      >
        <FileText className="h-3 w-3" /> + MD
      </button>
      <div className="flex-1 h-px bg-border" />
    </div>
  );
}

// ─── NotebookEditor ───────────────────────────────────────────────────────────

export function NotebookEditor({
  token,
  initialNotebook,
  historyContainerRef,
  onHistoryOpenChange,
}) {
  const [cells, setCells] = useState(loadCells);
  const [notebookId, setNotebookId] = useState(null);
  const [notebookName, setNotebookName] = useState(
    () => localStorage.getItem(NAME_KEY) || 'my_notebook'
  );
  const [editingName, setEditingName] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [runningCellId, setRunningCellId] = useState(null);
  // Created-at of the *current* notebook record. Used to filter run history so
  // that re-creating a notebook with a previously-used name doesn't surface the
  // dead notebook's runs. Captured from createOrGetNotebook.
  const [notebookCreatedAt, setNotebookCreatedAt] = useState(null);
  // Per-notebook persisted outputs are keyed by notebook name (matches what we
  // pass to the kernel as `notebookId`). Hydrate from localStorage on mount.
  const [cellOutputs, setCellOutputs] = useState(() => {
    try {
      const seedName = (localStorage.getItem(NAME_KEY) || 'my_notebook').replace(/\.py$/, '');
      return loadOutputs(seedName);
    } catch {
      return {};
    }
  });
  const [activeCellAI, setActiveCellAI] = useState(null); // cell.id or null
  const [notebookAIModels, setNotebookAIModels] = useState([]);
  // When a notebook was loaded from an .ipynb upload, hold its top-level
  // metadata (kernelspec, language_info, nbformat, nbformat_minor) so we can
  // round-trip a valid .ipynb JSON back to the server on save. Cells live in
  // the regular `cells` state and render through the normal editor UI.
  const [ipynbMeta, setIpynbMeta] = useState(null);
  // Run-history side panel
  const [showHistory, setShowHistory] = useState(false);

  // Notify parent when history open state changes so it can show the portal container.
  useEffect(() => {
    onHistoryOpenChange?.(showHistory);
  }, [showHistory, onHistoryOpenChange]);
  const [runs, setRuns] = useState([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  // When set, the editor switches to "run review" mode: cells are read-only,
  // each code cell shows the matching child run's stdout, and the toolbar
  // collapses to {Back, run id, time}. Loaded by clicking a row in History.
  const [viewingRun, setViewingRun] = useState(null);
  // viewingRun shape: {
  //   run: {id, run_name, status, started_at, finished_at, duration_seconds,
  //         stdout, kind, metrics, ...},
  //   children: [{id, cell_id, status, stdout, duration_seconds, ...}],
  //   childrenByCellId: Map<string, child>,
  // }
  const kernelCancelRef = useRef(null);
  const runAllCancelledRef = useRef(false);
  const runAllLogsRef = useRef(null); // non-null during a run-all; collects all cell log lines
  const nameInputRef = useRef(null);
  const cellRefs = useRef({}); // cell.id -> DOM node for scroll
  const execCounter = useRef(0);
  // Live run-all progress (sticky banner)
  const [runProgress, setRunProgress] = useState(null); // { currentIndex, total, startedAt }
  // Pre-filled AI prompt for "Fix with AI" on errors
  const [aiPrefill, setAiPrefill] = useState(''); // empty unless triggered from error

  // The Run All parent row is created in the DB before any cell executes
  // (see handleRunAll → createNotebookRun), so the live execution shows up
  // in `runs` with its real UUID v4. No synthetic placeholder needed — we
  // just expose `runs` directly. Clicking the running row enters review mode
  // which shows whichever cells have completed so far.
  const historyRuns = runs;

  // Persist cells to localStorage on change
  useEffect(() => {
    saveCells(cells);
  }, [cells]);

  useEffect(() => {
    try {
      localStorage.setItem(NAME_KEY, notebookName);
    } catch {
      /* ignore */
    }
  }, [notebookName]);

  useEffect(() => {
    if (editingName) nameInputRef.current?.select();
  }, [editingName]);

  // Load AI models once on mount
  useEffect(() => {
    getNotebookAIModels()
      .then((res) => {
        // Discovery API: { data: { anthropic: [{provider, models:[]}], grok: [...], openai: [...] } }
        const flat = [];
        const providers = res.data?.data ?? {};
        for (const [provider, entries] of Object.entries(providers)) {
          for (const entry of Array.isArray(entries) ? entries : []) {
            for (const modelId of entry.models ?? []) {
              flat.push({ id: modelId, name: modelId, provider });
            }
          }
        }
        setNotebookAIModels(flat);
      })
      .catch(() => {
        /* use defaults in CellAIPrompt */
      });
  }, []);

  // The notebook UUID + created_at come straight from the parent's /list
  // response. There is no separate /meta endpoint anymore — every row in
  // the sidebar carries its id, so we just lift it into editor state.
  // Brand-new notebooks (default "my_notebook" with no DB row yet) start
  // with notebookId=null; after the first Save we resolve the id by
  // re-fetching /list and matching by name.
  useEffect(() => {
    if (initialNotebook?.id && UUID_RE.test(initialNotebook.id)) {
      setNotebookId(initialNotebook.id);
      setNotebookCreatedAt(initialNotebook.created_at ?? null);
    } else {
      setNotebookId(null);
      setNotebookCreatedAt(null);
    }
  }, [initialNotebook?.id, initialNotebook?.created_at]);

  // Resolve a freshly-created notebook's UUID by re-listing after save.
  const refreshNotebookIdByName = useCallback(async () => {
    const name = (notebookName || '').trim().replace(/\.py$/, '');
    if (!name) return;
    try {
      const res = await listNotebooks();
      const all = res.data?.notebooks ?? res.data ?? [];
      const hit = (Array.isArray(all) ? all : []).find((n) => n?.name === name);
      if (hit?.id) {
        setNotebookId(hit.id);
        setNotebookCreatedAt(hit.created_at ?? null);
      }
    } catch {
      /* non-fatal — the user can refresh manually */
    }
  }, [notebookName]);

  // Persist per-notebook cell outputs to localStorage so they survive
  // navigating away and back to the notebook. Keyed by notebookName (which
  // also serves as the kernel id today).
  useEffect(() => {
    const key = (notebookName || '').trim().replace(/\.py$/, '');
    if (!key) return;
    saveOutputs(key, cellOutputs);
  }, [cellOutputs, notebookName]);

  // When the parent clears the open notebook (e.g. after delete navigates to
  // /notebooks), reset the editor to a fresh "new notebook" state. Without
  // this the deleted notebook's cells and name linger from localStorage.
  useEffect(() => {
    if (initialNotebook) return;
    kernelCancelRef.current?.();
    kernelCancelRef.current = null;
    runAllCancelledRef.current = true;
    setRunning(false);
    setRunningCellId(null);
    setRunProgress(null);

    execCounter.current = 0;
    const defaults = DEFAULT_CELLS();
    saveCells(defaults);
    setCells(defaults);
    setNotebookName('my_notebook');
    setNotebookId(null);
    setNotebookCreatedAt(null);
    setIpynbMeta(null);
    setCellOutputs({});
    try {
      localStorage.setItem(NAME_KEY, 'my_notebook');
    } catch {
      /* ignore */
    }
  }, [initialNotebook]);

  // Load an existing notebook when the parent switches us to editing one.
  // Also fully reset run-state — without this, switching notebooks would leave
  // a phantom "Stop" button + "Running cell N/M" indicator from the previous
  // notebook still visible.
  useEffect(() => {
    if (!initialNotebook) return;
    // Cancel any in-flight kernel SSE for the previous notebook before switching.
    kernelCancelRef.current?.();
    kernelCancelRef.current = null;
    runAllCancelledRef.current = true;
    setRunning(false);
    setRunningCellId(null);
    setRunProgress(null);

    execCounter.current = 0;
    // Hydrate cached outputs for the notebook we're about to load.
    const targetKey = (initialNotebook.name || '').replace(/\.py$/, '');
    setCellOutputs(loadOutputs(targetKey));

    const name = initialNotebook.name;
    getNotebookContent(name)
      .then((res) => {
        const raw = res.data?.content ?? '';

        // Detect raw .ipynb JSON (preferred — preserves markdown cells).
        let ipynbParsed = null;
        try {
          const maybe = JSON.parse(raw);
          if (Array.isArray(maybe?.cells)) ipynbParsed = maybe;
        } catch {
          /* not JSON — treat as plain Python */
        }

        if (ipynbParsed) {
          // Map ipynb cells -> editor cells. `source` may be a string or an
          // array of lines per the nbformat spec; normalize to a string.
          const loaded = (ipynbParsed.cells || [])
            .filter((c) => c?.cell_type === 'code' || c?.cell_type === 'markdown')
            .map((c) => {
              const src = Array.isArray(c.source) ? c.source.join('') : (c.source ?? '');
              return makeCell(c.cell_type === 'markdown' ? 'markdown' : 'code', src);
            });
          setIpynbMeta({
            metadata: ipynbParsed.metadata ?? {},
            nbformat: ipynbParsed.nbformat ?? 4,
            nbformat_minor: ipynbParsed.nbformat_minor ?? 5,
          });
          saveCells(loaded);
          setCells(loaded);
          setNotebookName(name);
          // outputs already hydrated from localStorage above; do not clear here
          toast.success(`Opened "${name}.ipynb"`);
        } else {
          setIpynbMeta(null);
          const SEP =
            '\n\n# \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n';
          const chunks = raw.split(SEP);
          const loaded = chunks.map((s) => makeCell('code', s));
          saveCells(loaded);
          setCells(loaded);
          const cleanName = name.replace(/\.py$/, '');
          setNotebookName(cleanName);
          // outputs already hydrated from localStorage above; do not clear here
          toast.success(`Opened "${cleanName}" in JupyterLab`);
        }
      })
      .catch(() => toast.error('Failed to load notebook content'));
  }, [initialNotebook]);

  // ── cell operations ──────────────────────────────────────────────────────────

  const addCell = (type, afterIndex = cells.length - 1) => {
    const cell = makeCell(type);
    setCells((prev) => {
      const next = [...prev];
      next.splice(afterIndex + 1, 0, cell);
      return next;
    });
  };

  const updateCell = (updated) => {
    setCells((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const deleteCell = (id) => {
    setCells((prev) => prev.filter((c) => c.id !== id));
  };

  const moveCell = (id, dir) => {
    setCells((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const to = idx + dir;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[to]] = [next[to], next[idx]];
      return next;
    });
  };

  const resetNotebook = () => {
    const defaults = DEFAULT_CELLS();
    // Synchronously clear localStorage so a page reload also sees defaults
    saveCells(defaults);
    try {
      localStorage.setItem(NAME_KEY, 'my_notebook');
    } catch {
      /* ignore */
    }
    setCells(defaults);
    setNotebookName('my_notebook');
    setNotebookId(null);
    setCellOutputs({});
    toast.success('Notebook reset to defaults');
  };

  // ── save to server ───────────────────────────────────────────────────────────

  const getCodeContent = () => {
    return cells
      .filter((c) => c.type === 'code')
      .map((c) => c.source)
      .join('\n\n# ────────────────────────────────────────\n\n');
  };

  // Serialize current editor cells back to a valid .ipynb JSON string,
  // preserving the original notebook metadata captured on load.
  const getIpynbContent = () => {
    const ipynbCells = cells.map((c) => ({
      cell_type: c.type === 'markdown' ? 'markdown' : 'code',
      metadata: {},
      source: c.source ?? '',
      ...(c.type === 'markdown' ? {} : { execution_count: null, outputs: [] }),
    }));
    const nb = {
      cells: ipynbCells,
      metadata: ipynbMeta?.metadata ?? {},
      nbformat: ipynbMeta?.nbformat ?? 4,
      nbformat_minor: ipynbMeta?.nbformat_minor ?? 5,
    };
    return JSON.stringify(nb, null, 1);
  };

  const handleSave = async () => {
    const name = notebookName.trim().replace(/\.py$/, '') || 'my_notebook';
    setSaving(true);
    try {
      const isIpynb = ipynbMeta != null;
      const content = isIpynb ? getIpynbContent() : getCodeContent();
      await updateNotebookContent(notebookId || name, content);
      toast.success(`Saved as "${name}${isIpynb ? '.ipynb' : '.py'}" on server`);
      // Brand-new notebooks won't have a UUID until the row exists. Resolve
      // it now so subsequent runs / history filter by the correct id.
      if (!notebookId) await refreshNotebookIdByName();
    } catch {
      toast.error('Save to server failed');
    } finally {
      setSaving(false);
    }
  };

  const appendCellLog = useCallback((cellId, line) => {
    setCellOutputs((prev) => ({
      ...prev,
      [cellId]: { ...prev[cellId], logs: [...(prev[cellId]?.logs ?? []), line] },
    }));
    if (runAllLogsRef.current !== null) runAllLogsRef.current.push(line);
  }, []);

  const finishCellRun = useCallback((cellId, result) => {
    const status =
      result.status === 'success'
        ? 'success'
        : result.status === 'cancelled'
          ? 'cancelled'
          : 'error';
    setCellOutputs((prev) => ({
      ...prev,
      [cellId]: {
        ...prev[cellId],
        status,
        finishedAt: performance.now(),
      },
    }));
    setRunningCellId(null);
    kernelCancelRef.current = null;
  }, []);

  const recordCellRunId = useCallback((cellId, runId) => {
    setCellOutputs((prev) => ({
      ...prev,
      [cellId]: { ...prev[cellId], runId },
    }));
  }, []);

  const executeCellWithKernel = useCallback(
    (cell, nbId, parentRunId = null) => {
      return new Promise((resolve) => {
        const startedAt = performance.now();
        execCounter.current += 1;
        const execCount = execCounter.current;

        setRunningCellId(cell.id);
        setCellOutputs((prev) => ({
          ...prev,
          [cell.id]: {
            logs: [],
            status: 'running',
            startedAt,
            finishedAt: null,
            execCount,
            runId: null,
          },
        }));

        const handleLog = (line) => appendCellLog(cell.id, line);
        const handleComplete = (result) => {
          finishCellRun(cell.id, result);
          resolve(result);
        };
        const handleRunId = (runId) => recordCellRunId(cell.id, runId);

        kernelCancelRef.current = kernelExecuteCell(
          {
            notebookId: nbId,
            source: cell.source,
            token,
            timeoutSeconds: 300,
            cellId: cell.id,
            parentRunId,
            notebookUuid: notebookId,
          },
          handleLog,
          handleComplete,
          handleRunId
        );
      });
    },
    [appendCellLog, finishCellRun, notebookId, recordCellRunId, token]
  );

  const handleRunAll = async () => {
    const name = notebookName.trim().replace(/\.py$/, '') || 'my_notebook';
    // Save first, preserving the original notebook format for .ipynb content
    try {
      const contentToSave = ipynbMeta != null ? getIpynbContent() : getCodeContent();
      await updateNotebookContent(notebookId || name, contentToSave);
    } catch {
      toast.error('Failed to save before running');
      return;
    }

    const codeCells = cells.filter((c) => c.type === 'code' && c.source?.trim());
    if (codeCells.length === 0) {
      toast.error('No code cells to run');
      return;
    }

    runAllCancelledRef.current = false;
    runAllLogsRef.current = [];
    setCellOutputs({});
    setRunning(true);
    const startedAtMs = getPerformanceTime();
    setRunProgress({ currentIndex: 0, total: codeCells.length, startedAt: startedAtMs });

    // Create a parent 'run-all' row in the DB so the batch is visible in
    // history immediately. If the API call fails we still proceed — the
    // child cell rows will be ungrouped but still recorded.
    let parentRunId = null;
    try {
      const res = await createNotebookRun({
        notebookId,
        notebookName: name,
        kind: 'run-all',
      });
      parentRunId = res.data?.id ?? null;
    } catch {
      /* non-fatal; cell rows will still be created */
    }

    // Surface the parent row in the history list immediately, with its real
    // UUID, so the user can click it mid-run and watch progress.
    fetchRuns();

    // Start from a fresh kernel so Run All behaves consistently like a full rerun.
    await kernelShutdown(name).catch(() => {});

    let failedCellNumber = null;
    for (const [index, codeCell] of codeCells.entries()) {
      if (runAllCancelledRef.current) break;
      setRunProgress((prev) => (prev ? { ...prev, currentIndex: index } : prev));
      const result = await executeCellWithKernel(codeCell, name, parentRunId);
      // Refresh the history each time a cell completes so finished children
      // appear in the live run review without manual refresh.
      fetchRuns();
      if (runAllCancelledRef.current) break;
      if (result?.status !== 'success') {
        failedCellNumber = index + 1;
        break;
      }
    }

    setRunProgress(null);

    const wasCancelled = runAllCancelledRef.current;
    const finalStatus = wasCancelled ? 'cancelled' : failedCellNumber != null ? 'error' : 'success';
    const durationSec = (getPerformanceTime() - startedAtMs) / 1000;

    if (parentRunId) {
      finalizeNotebookRun(parentRunId, {
        status: finalStatus,
        durationSeconds: durationSec,
        stdout: (runAllLogsRef.current ?? []).join('\n'),
      }).catch(() => {});
    }
    runAllLogsRef.current = null;

    if (wasCancelled) {
      setRunning(false);
      runAllCancelledRef.current = false;
      // Always refresh history so the cancelled batch row shows up.
      fetchRuns();
      return;
    }

    if (failedCellNumber != null) {
      toast.error(`Run failed at code cell ${failedCellNumber}`);
    } else {
      toast.success('Run complete');
    }
    setRunning(false);
    // Refresh history regardless of panel state; the active-run synthesis is
    // gone now that the DB row exists.
    fetchRuns();
  };

  // ── run history ──────────────────────────────────────────────────────────────

  // Fetch runs for the current notebook from the DB. Always scopes by
  // notebook_id so cross-notebook leakage is impossible at the source.
  // If notebookId hasn't been resolved yet (createOrGetNotebook in flight),
  // skip the fetch entirely — otherwise the request would hit /runs with no
  // filter and return every run in the org.
  const fetchRuns = useCallback(async () => {
    if (!notebookId) {
      setRuns([]);
      return;
    }
    const name = (notebookName || '').trim().replace(/\.py$/, '');
    setLoadingRuns(true);
    try {
      const res = await listNotebookRunsFiltered({
        notebookId,
        includeChildren: false,
        limit: 100,
      });
      const all = res.data?.runs ?? res.data ?? [];
      let mine = Array.isArray(all) ? all : [];
      // Backfill safety: rows that predate the notebook_id column have
      // notebook_id=null. The server returns them when filtering, so do a
      // client-side guard: only keep rows whose notebook_id matches OR
      // (legacy) whose run_name prefix matches and was created after the
      // notebook itself.
      const cutoff = notebookCreatedAt ? new Date(notebookCreatedAt).getTime() : null;
      const prefix = `${name}_`;
      mine = mine.filter((r) => {
        if (r?.notebook_id === notebookId) return true;
        if (r?.notebook_id) return false; // belongs to a different notebook
        const nameMatch = r?.run_name === name || r?.run_name?.startsWith(prefix);
        if (!nameMatch) return false;
        if (cutoff == null) return true;
        const ts =
          (r?.started_at && new Date(r.started_at).getTime()) ||
          (r?.created_at && new Date(r.created_at).getTime()) ||
          0;
        return ts >= cutoff;
      });
      setRuns(mine);
    } catch {
      // Silent — history is a side panel, not core functionality.
    } finally {
      setLoadingRuns(false);
    }
  }, [notebookName, notebookId, notebookCreatedAt]);

  // Load runs when the panel is opened or the notebook changes.
  useEffect(() => {
    if (showHistory) fetchRuns();
  }, [showHistory, fetchRuns]);

  const handleRunCell = async (cell) => {
    if (cell.type !== 'code' || !cell.source?.trim()) return;

    // Kernel routes by name (mirrors filesystem), but we still pass notebookId
    // (UUID) to the body so the backend can populate the notebook_runs FK.
    const nbId = notebookName.trim().replace(/\.py$/, '') || 'my_notebook';

    // Cancel any in-flight kernel execution for this notebook.
    kernelCancelRef.current?.();
    kernelCancelRef.current = null;
    runAllCancelledRef.current = false;
    await executeCellWithKernel(cell, nbId);
    // Refresh history so the just-recorded cell run is visible.
    fetchRuns();
  };

  const handleStop = () => {
    runAllCancelledRef.current = true;
    kernelCancelRef.current?.();
    kernelCancelRef.current = null;
    setRunning(false);
    setRunningCellId(null);
    setRunProgress(null);
  };

  // ── Run review mode ─────────────────────────────────────────────────────────

  const loadRunForReview = useCallback(async (run) => {
    if (!run?.id && !run?.run_name) return;
    try {
      const res = await getNotebookRunDetail(run.id || run.run_name);
      const detail = res.data || {};
      const children = Array.isArray(detail.children) ? detail.children : [];
      const childrenByCellId = new Map();
      for (const c of children) {
        if (c?.cell_id) childrenByCellId.set(c.cell_id, c);
      }
      setViewingRun({ run: detail.run || run, children, childrenByCellId });
    } catch {
      // Fall back to whatever the list row already has — no children.
      setViewingRun({ run, children: [], childrenByCellId: new Map() });
    }
  }, []);

  const exitRunReview = useCallback(() => {
    setViewingRun(null);
  }, []);

  // Auto-exit review mode when the user switches notebooks.
  useEffect(() => {
    setViewingRun(null);
  }, [initialNotebook?.id]);

  // ── Run-review derived data ────────────────────────────────────────────────

  // Outputs map for the review view: maps each code cell.id to a synthetic
  // "output" object derived from the child run row that executed it.
  //
  // Matching strategy (cell_id is unstable across reloads because makeCell
  // generates fresh UUIDs every time a notebook is opened):
  //   1. Exact: match by cell_id (works for runs in the same session).
  //   2. Positional: the Nth code cell maps to the Nth child run, by execution
  //      order (children are ordered by created_at). Robust as long as cells
  //      weren't reordered or added/removed since the run.
  //   3. Source: as a tiebreaker, only match if the cell's current source
  //      starts with the same first non-empty line as the child's source
  //      (best-effort heuristic; we don't store the source per child yet).
  const reviewOutputs = useMemo(() => {
    if (!viewingRun) return null;
    const out = {};
    const codeCells = cells.filter((c) => c.type === 'code');
    const children = viewingRun.children || [];
    const usedChildIds = new Set();

    // Pass 1: exact cell_id match
    for (const cell of codeCells) {
      const child = viewingRun.childrenByCellId.get(cell.id);
      if (child) {
        out[cell.id] = childToOutput(child);
        usedChildIds.add(child.id);
      }
    }
    // Pass 2: positional fallback for any code cells that didn't match by id
    let cursor = 0;
    for (const cell of codeCells) {
      if (out[cell.id]) continue;
      while (cursor < children.length && usedChildIds.has(children[cursor].id)) cursor += 1;
      if (cursor >= children.length) break;
      out[cell.id] = childToOutput(children[cursor]);
      usedChildIds.add(children[cursor].id);
      cursor += 1;
    }
    return out;
  }, [viewingRun, cells]);

  // Synthetic markdown cells injected at top (run details + metrics) and
  // bottom (combined log). We keep them out of `cells` state so they don't
  // pollute the saved notebook content.
  const reviewSyntheticCells = useMemo(() => {
    if (!viewingRun) return null;
    const r = viewingRun.run || {};
    const fmtTs = (iso) => {
      if (!iso) return '—';
      try {
        return new Date(iso).toLocaleString();
      } catch {
        return iso;
      }
    };
    const fmtDur = (s) => {
      if (s == null) return '—';
      if (s < 1) return `${Math.round(s * 1000)} ms`;
      if (s < 60) return `${Number(s).toFixed(2)} s`;
      const m = Math.floor(s / 60);
      const sec = (s % 60).toFixed(0);
      return `${m}m ${sec}s`;
    };
    const shortId =
      String(r.id || '')
        .replace(/-/g, '')
        .slice(-8) || '------';
    const detailMd = [
      `## Execution \`#${shortId}\``,
      '',
      `| Field | Value |`,
      `| --- | --- |`,
      `| **Run ID** | \`${r.id || '—'}\` |`,
      `| **Run name** | \`${r.run_name || '—'}\` |`,
      `| **Kind** | ${r.kind || '—'} |`,
      `| **Status** | ${r.status || '—'} |`,
      `| **Started** | ${fmtTs(r.started_at)} |`,
      `| **Finished** | ${fmtTs(r.finished_at || r.created_at)} |`,
      `| **Duration** | ${fmtDur(r.duration_seconds)} |`,
      `| **Cells** | ${viewingRun.children.length || 'n/a'} |`,
    ].join('\n');

    const metrics = r.metrics || {};
    const metricKeys = Object.keys(metrics);
    const metricsMd = metricKeys.length
      ? [
          `### Metrics`,
          '',
          `| Metric | Value |`,
          `| --- | --- |`,
          ...metricKeys.map(
            (k) =>
              `| ${k} | ${typeof metrics[k] === 'object' ? JSON.stringify(metrics[k]) : metrics[k]} |`
          ),
        ].join('\n')
      : `### Metrics\n\n_No metrics recorded for this run._`;

    const top = {
      id: '__review_top__',
      type: 'markdown',
      source: `${detailMd}\n\n${metricsMd}`,
      __synthetic: true,
    };
    return { top };
  }, [viewingRun]);

  const displayedCells = useMemo(() => {
    if (!viewingRun || !reviewSyntheticCells) return cells;
    // The bottom panel (execution log + Copy/Download) is rendered as a real
    // React component below the cells loop, not as a synthetic markdown cell,
    // so the buttons are clickable.
    return [reviewSyntheticCells.top, ...cells];
  }, [viewingRun, reviewSyntheticCells, cells]);

  const handleFixWithAI = useCallback((cell, traceback) => {
    const summary = traceback?.message ? `${traceback.type}: ${traceback.message}` : 'this error';
    const prompt = `Fix this error: ${summary}\n\nThe code in this cell raised an exception. Modify the cell to resolve it without changing unrelated behavior.`;
    setAiPrefill(prompt);
    setActiveCellAI(cell.id);
  }, []);

  const scrollToRunningCell = useCallback(() => {
    if (!runningCellId) return;
    const node = cellRefs.current[runningCellId];
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [runningCellId]);

  // Keyboard shortcuts: ⌘S save, ⌘⇧↵ run all, ⌘. stop, ⌘I AI prompt
  useNotebookHotkeys({
    onSave: handleSave,
    onRunAll: () => {
      if (!running) handleRunAll();
    },
    onStop: () => {
      if (running) handleStop();
    },
    onAIToggle: () => setActiveCellAI((v) => (v ? null : (cells[0]?.id ?? null))),
  });

  // ── AI diff apply ─────────────────────────────────────────────────────────────

  const handleApplyDiff = useCallback((cellId, operations, shouldRun) => {
    setCells((prev) => {
      const next = [...prev];
      const idx = next.findIndex((c) => c.id === cellId);
      if (idx < 0) return prev;

      let offset = 0; // tracks index shift as we insert/delete

      for (const op of operations) {
        const targetIdx = idx + offset;
        switch (op.action) {
          case 'modify_current': {
            const applyIdx = op.target_index != null ? op.target_index : targetIdx;
            if (applyIdx >= 0 && applyIdx < next.length) {
              next[applyIdx] = {
                ...next[applyIdx],
                source: op.content,
                type: op.cell_type || next[applyIdx].type,
              };
            }
            break;
          }
          case 'insert_after': {
            const cell = makeCell(op.cell_type || 'code', op.content);
            next.splice(targetIdx + 1, 0, cell);
            offset += 1;
            break;
          }
          case 'insert_before': {
            const cell = makeCell(op.cell_type || 'code', op.content);
            next.splice(targetIdx, 0, cell);
            offset += 1;
            break;
          }
          case 'delete_current':
            next.splice(targetIdx, 1);
            offset -= 1;
            break;
          default:
            break;
        }
      }
      return next;
    });

    setActiveCellAI(null);
    toast.success('AI changes applied');

    if (shouldRun) {
      // Run the target cell after state update
      setTimeout(() => {
        setCells((prev) => {
          const cell = prev.find((c) => c.id === cellId);
          if (cell?.type === 'code') handleRunCell(cell);
          return prev;
        });
      }, 50);
    }
  }, []);

  // ── render ────────────────────────────────────────────────────────────────────

  // Compact toolbar for run review mode: Back · run id · started time · duration.
  const reviewHeader = viewingRun
    ? (() => {
        const r = viewingRun.run || {};
        const shortId =
          String(r.id || '')
            .replace(/-/g, '')
            .slice(-8) || '------';
        const startedAt = r.started_at ? new Date(r.started_at).toLocaleString() : '—';
        const dur =
          r.duration_seconds == null
            ? null
            : r.duration_seconds < 1
              ? `${Math.round(r.duration_seconds * 1000)} ms`
              : `${Number(r.duration_seconds).toFixed(2)} s`;
        const statusColor =
          r.status === 'success'
            ? 'text-emerald-500'
            : r.status === 'cancelled'
              ? 'text-amber-500'
              : r.status === 'running'
                ? 'text-blue-500'
                : 'text-red-500';
        return (
          <div className="flex items-center gap-3 px-4 py-2 border-b shrink-0 bg-muted/40">
            <button
              type="button"
              onClick={exitRunReview}
              title="Back to notebook"
              className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border border-zinc-500/30 text-muted-foreground hover:text-foreground hover:border-zinc-500/60 transition-colors"
            >
              <ChevronRight className="h-3.5 w-3.5 rotate-180" /> Back
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Execution</span>
              <code className="font-mono font-semibold">#{shortId}</code>
              <span className={`uppercase tracking-wide font-semibold text-[10px] ${statusColor}`}>
                {r.status || 'unknown'}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">· {startedAt}</span>
            {dur && (
              <span className="text-xs font-mono tabular-nums text-muted-foreground">· {dur}</span>
            )}
            <button
              type="button"
              onClick={exitRunReview}
              title="Close run review"
              className="ml-auto p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })()
    : null;

  return (
    <div className="flex flex-col h-full min-h-0 bg-background">
      {viewingRun ? (
        reviewHeader
      ) : (
        /* Toolbar */
        <div className="flex items-center gap-2 px-4 py-2 border-b shrink-0 bg-background flex-wrap gap-y-1.5">
          {/* Notebook name */}
          <div className="flex items-center gap-1.5">
            {editingName ? (
              <input
                ref={nameInputRef}
                value={notebookName}
                onChange={(e) => setNotebookName(e.target.value)}
                onBlur={() => setEditingName(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') setEditingName(false);
                }}
                className="border rounded px-2 py-0.5 text-sm font-mono font-medium w-48 outline-none focus:ring-1 focus:ring-primary bg-muted"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingName(true)}
                title="Click to rename"
                className="flex items-center gap-1 text-sm font-mono font-semibold hover:text-primary transition-colors group/name"
              >
                {notebookName}
                {ipynbMeta ? '.ipynb' : '.py'}
                <Pencil className="h-3 w-3 text-muted-foreground opacity-0 group-hover/name:opacity-100 transition-opacity" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => addCell('code')}
              className="flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-blue-500/30 text-blue-500 hover:bg-blue-500/10 transition-colors font-medium"
            >
              <Plus className="h-3 w-3" />
              <Code2 className="h-3.5 w-3.5" /> Code
            </button>
            <button
              type="button"
              onClick={() => addCell('markdown')}
              className="flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-green-500/30 text-green-600 dark:text-green-400 hover:bg-green-500/10 transition-colors font-medium"
            >
              <Plus className="h-3 w-3" />
              <FileText className="h-3.5 w-3.5" /> Markdown
            </button>
          </div>

          {/* Centered inline run progress (visible only while running) */}
          <div className="flex-1 flex justify-center min-w-0">
            <RunProgressBar
              running={running && runProgress != null}
              currentIndex={runProgress?.currentIndex}
              total={runProgress?.total}
              startedAt={runProgress?.startedAt}
              onScrollToCell={scrollToRunningCell}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCellAI((v) => (v ? null : (cells[0]?.id ?? null)))}
              title="AI Assist (select a cell to use sparkle buttons)"
              className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-indigo-500/30 text-indigo-400/70 hover:text-indigo-400 hover:border-indigo-500/60 hover:bg-indigo-500/5 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" /> AI
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              title="Toggle run history"
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                showHistory
                  ? 'border-blue-500/60 text-blue-400 bg-blue-500/10'
                  : 'border-zinc-500/30 text-muted-foreground hover:text-foreground hover:border-zinc-500/60'
              }`}
            >
              <History className="h-3.5 w-3.5" /> History
            </button>
            <button
              type="button"
              onClick={resetNotebook}
              title="Reset notebook to defaults"
              className="flex items-center gap-1 px-2 py-1 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            {Object.keys(cellOutputs).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCellOutputs({});
                }}
                className="flex items-center gap-1 px-2 py-1 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={handleSave}
              disabled={saving}
              className="h-8 gap-1.5 text-xs"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save
            </Button>
            {running ? (
              <Button
                size="sm"
                variant="destructive"
                onClick={handleStop}
                className="h-8 gap-1.5 text-xs"
              >
                <StopCircle className="h-3.5 w-3.5" /> Stop
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={handleRunAll}
                disabled={
                  saving ||
                  runningCellId != null ||
                  cells.filter((c) => c.type === 'code').length === 0
                }
                className="h-8 gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Run All
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Notebook body + optional left-side history popover */}
      <div className="relative flex flex-1 min-h-0">
        <div className="flex-1 min-w-0 overflow-y-auto">
          <div className="p-5 space-y-3">
            {(viewingRun ? displayedCells : cells).length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
                <p className="text-sm">No cells. Add a Code or Markdown cell above.</p>
              </div>
            )}
            {(viewingRun ? displayedCells : cells).map((cell, idx, list) => (
              <div
                key={cell.id}
                className="group/wrap"
                ref={(node) => {
                  if (node) cellRefs.current[cell.id] = node;
                  else delete cellRefs.current[cell.id];
                }}
              >
                {cell.type === 'code' ? (
                  <CodeCellV2
                    cell={cell}
                    onChange={updateCell}
                    onDelete={() => deleteCell(cell.id)}
                    onMoveUp={() => moveCell(cell.id, -1)}
                    onMoveDown={() => moveCell(cell.id, 1)}
                    running={!viewingRun && runningCellId === cell.id}
                    output={(viewingRun ? reviewOutputs?.[cell.id] : cellOutputs[cell.id]) || null}
                    onRun={() => handleRunCell(cell)}
                    isFirst={idx === 0}
                    isLast={idx === list.length - 1}
                    onAIOpen={() => {
                      setAiPrefill('');
                      setActiveCellAI(cell.id);
                    }}
                    onFixWithAI={handleFixWithAI}
                    readOnly={!!viewingRun}
                    hideToolbar={!!viewingRun}
                  />
                ) : (
                  <MarkdownCellV2
                    cell={cell}
                    onChange={updateCell}
                    onDelete={() => deleteCell(cell.id)}
                    onMoveUp={() => moveCell(cell.id, -1)}
                    onMoveDown={() => moveCell(cell.id, 1)}
                    isFirst={idx === 0}
                    isLast={idx === list.length - 1}
                    onAIOpen={() => {
                      setAiPrefill('');
                      setActiveCellAI(cell.id);
                    }}
                    readOnly={!!viewingRun}
                    hideToolbar={!!viewingRun || !!cell.__synthetic}
                  />
                )}
                {/* Inline per-cell AI prompt (Colab-style) */}
                {!viewingRun && activeCellAI === cell.id && (
                  <CellAIPrompt
                    token={token}
                    cell={cell}
                    cellIndex={idx}
                    allCells={cells}
                    models={notebookAIModels}
                    initialPrompt={aiPrefill}
                    onApply={(ops, run) => handleApplyDiff(cell.id, ops, run)}
                    onCancel={() => setActiveCellAI(null)}
                  />
                )}
                {!viewingRun && <AddCellBar onAdd={(t) => addCell(t, idx)} />}
              </div>
            ))}
            {viewingRun && (
              <>
                <ExecutionLogPanel run={viewingRun.run} />
                {Array.isArray(viewingRun.run?.panels) && viewingRun.run.panels.length > 0 && (
                  <div className="mt-4">
                    <div className="px-3 py-1.5 mb-2 border rounded-t-lg bg-muted/30 border-border">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Panels
                      </span>
                    </div>
                    <NotebookPanelRenderer panels={viewingRun.run.panels} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {showHistory &&
          historyContainerRef?.current &&
          createPortal(
            <div className="flex flex-col h-full overflow-hidden bg-background">
              <div className="flex items-center gap-1 px-3 py-2 border-b shrink-0">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Execution History
                </span>
                <button
                  type="button"
                  onClick={fetchRuns}
                  title="Refresh"
                  disabled={loadingRuns}
                  className="ml-auto p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRuns ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  title="Close"
                  className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <RunList
                runs={historyRuns}
                loading={loadingRuns}
                selectedRunName={viewingRun?.run?.run_name}
                onSelect={(r) => {
                  if (!r?.id && !r?.run_name) return;
                  loadRunForReview(r);
                }}
              />
            </div>,
            historyContainerRef.current
          )}
      </div>
    </div>
  );
}
