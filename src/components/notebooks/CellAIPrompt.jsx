import { useState, useRef, useEffect } from 'react';
import { Sparkles, SendHorizonal, Loader2, Check, X, Play, ChevronDown } from 'lucide-react';
import { notebookAICellDiff } from '@/services/apiService';

// ─── CellAIPrompt ─────────────────────────────────────────────────────────────
// Inline per-cell AI panel (Colab-style).
// Props:
//   token       – auth token
//   cell        – the focused cell { id, type, source }
//   allCells    – all OTHER cells (background context)
//   models      – [{ id, name }] list; if empty, defaults are shown
//   onApply     – (operations, shouldRun) => void
//   onCancel    – () => void

const DEFAULT_MODELS = [
  { id: 'claude-sonnet-4-6', name: 'claude-sonnet-4-6', provider: 'anthropic' },
  { id: 'claude-haiku-4-5-20251001', name: 'claude-haiku-4-5-20251001', provider: 'anthropic' },
];

// Small label badge for diff operations
function OpBadge({ action }) {
  const map = {
    modify_current: {
      label: '~ Replace cell',
      cls: 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30',
    },
    insert_after: {
      label: '+ Insert after',
      cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
    },
    insert_before: {
      label: '+ Insert before',
      cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
    },
    delete_current: {
      label: '✕ Delete cell',
      cls: 'bg-red-500/20 text-red-400 border border-red-500/30',
    },
  };
  const { label, cls } = map[action] ?? { label: action, cls: 'bg-zinc-700 text-zinc-300' };
  return (
    <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${cls}`}>
      {label}
    </span>
  );
}

export default function CellAIPrompt({
  token,
  cell,
  cellIndex = 0,
  allCells = [],
  models = [],
  onApply,
  onCancel,
  initialPrompt = '',
}) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [selectedModel, setSelectedModel] = useState(() => {
    const list = models.length ? models : DEFAULT_MODELS;
    return list[0]?.id ?? '';
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { operations, explanation }
  const [error, setError] = useState(null);
  const textareaRef = useRef(null);

  // Update default model if models list arrives after mount
  useEffect(() => {
    if (models.length && !selectedModel) {
      setSelectedModel(models[0].id);
    }
  }, [models]);

  // Auto-focus prompt textarea
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const modelList = models.length ? models : DEFAULT_MODELS;

  const handleSend = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const contextCells = allCells.map((c, i) => ({
        index: i,
        source: c.source ?? '',
        type: c.type ?? 'code',
        is_selected: c.id === cell.id,
      }));
      const data = await notebookAICellDiff({
        prompt: prompt.trim(),
        cellSource: cell.source ?? '',
        cellType: cell.type ?? 'code',
        cellIndex,
        contextCells,
        model: selectedModel,
        token,
      });
      setResult(data);
    } catch (err) {
      setError(err.message ?? 'AI request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
    if (e.key === 'Escape') {
      onCancel();
    }
  };

  const handleAccept = () => {
    if (!result) return;
    onApply(result.operations, false);
  };

  const handleAcceptAndRun = () => {
    if (!result) return;
    onApply(result.operations, true);
  };

  return (
    <div className="mx-0 my-1 rounded-lg border border-indigo-500/30 bg-zinc-950 shadow-lg shadow-indigo-900/10 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-1.5 px-3 py-2 bg-indigo-950/40 border-b border-indigo-500/20">
        <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
        <span className="text-xs font-medium text-indigo-300">AI Assist</span>
        <span className="text-[10px] text-zinc-500 ml-1">
          {cell.type === 'code' ? '(code cell)' : '(markdown cell)'}
        </span>
        <button
          type="button"
          onClick={onCancel}
          title="Close"
          className="ml-auto p-0.5 rounded hover:bg-zinc-700 text-zinc-500 hover:text-zinc-200 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Result diff view */}
      {result && (
        <div className="border-b border-zinc-800">
          {/* Action bar */}
          <div className="flex items-center gap-2 px-3 py-2 bg-zinc-900">
            <button
              type="button"
              onClick={handleAcceptAndRun}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors"
            >
              <Play className="h-3 w-3 fill-current" /> Accept &amp; Run
            </button>
            <button
              type="button"
              onClick={handleAccept}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-zinc-700 hover:bg-zinc-600 text-zinc-100 font-medium transition-colors"
            >
              <Check className="h-3 w-3" /> Accept
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-400 font-medium transition-colors"
            >
              <X className="h-3 w-3" /> Cancel
            </button>
            {result.explanation && (
              <span
                className="ml-2 text-[11px] text-zinc-500 truncate max-w-xs"
                title={result.explanation}
              >
                {result.explanation}
              </span>
            )}
          </div>

          {/* Operations preview */}
          <div className="divide-y divide-zinc-800/60">
            {result.operations.map((op, idx) => (
              <div key={idx} className="px-3 py-2.5">
                <div className="mb-1.5">
                  <OpBadge action={op.action} />
                  {op.cell_type && (
                    <span className="ml-1.5 text-[10px] text-zinc-500">{op.cell_type}</span>
                  )}
                </div>
                {op.action !== 'delete_current' && op.content && (
                  <pre className="text-xs text-zinc-200 font-mono bg-zinc-900 rounded p-2.5 overflow-auto max-h-60 whitespace-pre-wrap leading-relaxed border border-zinc-800">
                    {op.content}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="px-3 py-2 text-xs text-red-400 bg-red-950/20 border-b border-red-800/30">
          {error}
        </div>
      )}

      {/* Prompt input */}
      <div className="p-2.5">
        <div className="flex gap-2 items-end">
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={
              result
                ? 'Refine or ask a follow-up…'
                : 'What would you like me to do with this cell? (⌘↵ to send)'
            }
            className="flex-1 resize-none bg-zinc-900 border border-zinc-700 rounded text-xs text-zinc-100 placeholder-zinc-600 px-2.5 py-2 outline-none focus:border-indigo-500/60 transition-colors font-mono leading-relaxed"
            disabled={loading}
          />
          <div className="flex flex-col gap-1 shrink-0">
            {/* Model selector */}
            <div className="relative">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="appearance-none bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] pl-2 pr-5 py-1 rounded outline-none cursor-pointer hover:border-zinc-500 transition-colors"
                disabled={loading}
              >
                {/* Group by provider if available */}
                {Object.entries(
                  modelList.reduce((acc, m) => {
                    const grp = m.provider ?? 'other';
                    acc[grp] = acc[grp] ?? [];
                    acc[grp].push(m);
                    return acc;
                  }, {})
                ).map(([provider, items]) => (
                  <optgroup key={provider} label={provider}>
                    {items.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name ?? m.id}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 h-2.5 w-2.5 text-zinc-500 pointer-events-none" />
            </div>
            {/* Send button */}
            <button
              type="button"
              onClick={handleSend}
              disabled={loading || !prompt.trim()}
              title="Send (⌘↵)"
              className="flex items-center justify-center gap-1 px-3 py-1.5 rounded text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <SendHorizonal className="h-3 w-3" />
              )}
              {loading ? 'Thinking…' : 'Send'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
