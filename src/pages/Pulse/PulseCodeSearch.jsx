import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Code2, ExternalLink, Loader2, Search, X } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { pulseApi } from '@/services/pulseApiService';

const LANGUAGES = [
  'go',
  'python',
  'javascript',
  'typescript',
  'java',
  'c',
  'cpp',
  'csharp',
  'bash',
  'groovy',
];
const KINDS = ['function', 'method', 'class', 'type', 'interface'];

const kindColor = {
  function: 'bg-blue-50 text-blue-700 border-blue-200',
  method: 'bg-sky-50 text-sky-700 border-sky-200',
  class: 'bg-purple-50 text-purple-700 border-purple-200',
  type: 'bg-slate-100 text-slate-700 border-slate-200',
  interface: 'bg-teal-50 text-teal-700 border-teal-200',
};

const langColor = {
  go: 'bg-cyan-50 text-cyan-700',
  python: 'bg-yellow-50 text-yellow-700',
  javascript: 'bg-amber-50 text-amber-700',
  typescript: 'bg-blue-50 text-blue-700',
  java: 'bg-orange-50 text-orange-700',
  csharp: 'bg-violet-50 text-violet-700',
  c: 'bg-slate-100 text-slate-700',
  cpp: 'bg-slate-100 text-slate-700',
  bash: 'bg-green-50 text-green-700',
  groovy: 'bg-lime-50 text-lime-700',
};

function ScoreBar({ score }) {
  const pct = Math.min(100, Math.round((score || 0) * 100));
  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1.5 w-16 rounded-full bg-muted">
        <div className="h-1.5 rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-muted-foreground">{pct}%</span>
    </div>
  );
}

function SymbolPanel({ repoId, symbol, onClose }) {
  const [callers, setCallers] = useState(null);
  const [impact, setImpact] = useState(null);

  useEffect(() => {
    if (!symbol || !repoId) return;
    let active = true;
    Promise.all([
      pulseApi.codeGetCallers(repoId, symbol.name).catch(() => ({ callers: [], count: 0 })),
      pulseApi.codeGetImpact(repoId, [symbol.name]).catch(() => ({ impacted_services: [] })),
    ]).then(([callersRes, impactRes]) => {
      if (!active) return;
      setCallers(callersRes?.callers || []);
      setImpact(impactRes?.impact?.impacted_services || []);
    });
    return () => {
      active = false;
    };
  }, [repoId, symbol]);

  if (!symbol) return null;
  const loading = callers === null || impact === null;

  return (
    <div className="flex h-full flex-col border-l bg-background">
      {/* Header */}
      <div className="flex items-start justify-between border-b px-4 py-3">
        <div>
          <p className="font-semibold">{symbol.name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <span
              className={`rounded-full border px-2 py-0.5 text-xs ${kindColor[symbol.kind] || kindColor.type}`}
            >
              {symbol.kind}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${langColor[symbol.language] || 'bg-muted'}`}
            >
              {symbol.language}
            </span>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Location */}
      <div className="border-b px-4 py-3">
        <p className="text-xs text-muted-foreground">Location</p>
        <p className="mt-0.5 break-all font-mono text-xs">
          {symbol.file_path}
          {symbol.start_line ? `:${symbol.start_line}` : ''}
        </p>
      </div>

      {/* Callers */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          CALLERS {callers !== null ? `(${callers.length})` : ''}
        </p>
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : callers && callers.length > 0 ? (
          <ul className="space-y-1">
            {callers.slice(0, 20).map((c, i) => (
              <li key={i} className="rounded border bg-muted/30 px-2 py-1.5">
                <p className="font-mono text-xs text-foreground/90">{c.name || c.file_path || c}</p>
                {c.file_path && (
                  <p className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                    {c.file_path}
                    {c.line ? `:${c.line}` : ''}
                  </p>
                )}
                {c.import_ref && (
                  <p className="mt-0.5 break-all text-[11px] text-muted-foreground">
                    imports {c.import_ref}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No callers found in index.</p>
        )}

        {/* Cross-service impact */}
        {impact && impact.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              CROSS-SERVICE IMPACT ({impact.length})
            </p>
            <ul className="space-y-1.5">
              {impact.map((svc, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                  <span className="text-xs font-medium">{svc.service_name}</span>
                  <span className="text-xs text-muted-foreground">({svc.dependency_type})</span>
                  <Badge
                    variant="outline"
                    className={`ml-auto text-xs ${svc.risk_level === 'high' ? 'border-red-200 text-red-600' : 'border-amber-200 text-amber-600'}`}
                  >
                    {svc.risk_level}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PulseCodeSearch() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [repos, setRepos] = useState([]);
  const [selectedRepoId, setSelectedRepoId] = useState(searchParams.get('repo_id') || '');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('keyword'); // 'keyword' | 'semantic'
  const [language, setLanguage] = useState('');
  const [kind, setKind] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState(null);
  const debounceRef = useRef(null);

  // Load indexed repos on mount
  useEffect(() => {
    pulseApi
      .repoIntelligence()
      .then((res) => {
        const ready = (res?.repositories || []).filter((r) => r.status === 'ready');
        setRepos(ready);
        if (!selectedRepoId && ready.length > 0) {
          setSelectedRepoId(ready[0].repo_index_id);
        }
      })
      .catch(() => toast.error('Failed to load repositories'));
  }, [selectedRepoId]);

  const runSearch = useCallback(
    async (q) => {
      if (!q.trim() || !selectedRepoId) {
        setResults([]);
        return;
      }
      setSearching(true);
      try {
        const opts = {};
        if (language) opts.languages = [language];
        if (kind) opts.kind = kind;
        const res =
          mode === 'semantic'
            ? await pulseApi.codeSemanticSearch(selectedRepoId, q, opts)
            : await pulseApi.codeSearch(selectedRepoId, q, opts);
        setResults(res?.results || []);
      } catch {
        toast.error('Search failed');
        setResults([]);
      } finally {
        setSearching(false);
      }
    },
    [selectedRepoId, mode, language, kind]
  );

  const handleQueryChange = (e) => {
    const q = e.target.value;
    setQuery(q);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(q), 300);
  };

  const handleRepoChange = (e) => {
    setSelectedRepoId(e.target.value);
    setSearchParams(e.target.value ? { repo_id: e.target.value } : {});
    setResults([]);
    setSelectedSymbol(null);
  };

  const readyRepos = repos.filter((r) => r.status === 'ready');
  const noRepos = readyRepos.length === 0;

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/pulse')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Code2 className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-base font-semibold">Code Search</h1>
      </div>

      {noRepos ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
          <Code2 className="h-10 w-10 opacity-30" />
          <p className="text-sm font-medium">No indexed repositories yet.</p>
          <p className="max-w-xs text-xs">
            Go to the Pulse dashboard, open a repository, and click <strong>Index</strong> to enable
            code search.
          </p>
          <Button variant="outline" size="sm" onClick={() => navigate('/pulse')}>
            Go to Dashboard
          </Button>
        </div>
      ) : (
        <div className="flex flex-1 overflow-hidden">
          {/* Left panel: controls + results */}
          <div className="flex w-full flex-col overflow-hidden md:w-[480px] md:border-r">
            {/* Controls */}
            <div className="space-y-2 border-b p-3">
              {/* Repo select */}
              <select
                value={selectedRepoId}
                onChange={handleRepoChange}
                className="w-full rounded-md border bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Select repository…</option>
                {readyRepos.map((r) => (
                  <option key={r.repo_index_id || r.git_connection_id} value={r.repo_index_id}>
                    {r.repo_full_name} — {r.symbol_count?.toLocaleString() || 0} symbols
                  </option>
                ))}
              </select>

              {/* Search + mode toggle */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder={
                      mode === 'semantic'
                        ? 'Describe what you are looking for…'
                        : 'Symbol name or keyword…'
                    }
                    value={query}
                    onChange={handleQueryChange}
                    disabled={!selectedRepoId}
                  />
                </div>
                <Button
                  variant={mode === 'semantic' ? 'default' : 'outline'}
                  size="sm"
                  className="shrink-0 text-xs"
                  onClick={() => setMode(mode === 'semantic' ? 'keyword' : 'semantic')}
                  disabled={!selectedRepoId}
                >
                  {mode === 'semantic' ? 'Semantic' : 'Keyword'}
                </Button>
              </div>

              {/* Filters */}
              <div className="flex gap-2">
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="flex-1 rounded-md border bg-background px-2 py-1 text-xs focus:outline-none"
                >
                  <option value="">All languages</option>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                  className="flex-1 rounded-md border bg-background px-2 py-1 text-xs focus:outline-none"
                >
                  <option value="">All kinds</option>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Results */}
            <div className="flex-1 overflow-y-auto">
              {searching && (
                <div className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Searching…
                </div>
              )}

              {!searching && query && results.length === 0 && (
                <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                  No symbols found for &ldquo;{query}&rdquo;
                </div>
              )}

              {!searching && !query && (
                <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                  Type a symbol name or concept to search.
                </div>
              )}

              {results.map((result, i) => {
                const isSelected = selectedSymbol?.id === result.id;
                return (
                  <button
                    key={result.id || i}
                    type="button"
                    onClick={() => setSelectedSymbol(isSelected ? null : result)}
                    className={`w-full border-b px-4 py-3 text-left transition-colors hover:bg-muted/50 ${isSelected ? 'bg-muted' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm">{result.name}</span>
                      <ScoreBar score={result.fusion_score || result.bm25_score} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-xs ${kindColor[result.kind] || kindColor.type}`}
                      >
                        {result.kind}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs ${langColor[result.language] || 'bg-muted'}`}
                      >
                        {result.language}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {result.file_path}
                        {result.start_line ? `:${result.start_line}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right panel: symbol details */}
          {selectedSymbol ? (
            <div className="hidden flex-1 md:flex">
              <div className="flex w-full flex-col">
                <SymbolPanel
                  key={`${selectedRepoId}:${selectedSymbol.id}`}
                  repoId={selectedRepoId}
                  symbol={selectedSymbol}
                  onClose={() => setSelectedSymbol(null)}
                />
              </div>
            </div>
          ) : (
            <div className="hidden flex-1 items-center justify-center md:flex">
              <div className="text-center text-muted-foreground">
                <ExternalLink className="mx-auto mb-2 h-6 w-6 opacity-30" />
                <p className="text-sm">Select a result to view details</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
