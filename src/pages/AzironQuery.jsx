import { useState, useRef, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Search, Send } from 'lucide-react';
import { queryStarted, eventReceived, setQuery, queryReset } from '@/redux/slices/querySlice';
import AnswerView, { QueryStatusBar } from '@/components/query/AnswerView';
import { getBackendBaseUrl } from '@/lib/backendUrl';

function getToken() {
  try {
    const state = JSON.parse(localStorage.getItem('persist:root') ?? '{}');
    const auth = JSON.parse(state.auth ?? '{}');
    return auth.token ?? auth.accessToken ?? '';
  } catch {
    return '';
  }
}

export default function AzironQuery() {
  const dispatch = useDispatch();
  const { query, status, events, answer, error } = useSelector((s) => s.query);
  const [localQuery, setLocalQuery] = useState('');
  const abortRef = useRef(null);

  const handleSubmit = useCallback(
    async (e) => {
      e?.preventDefault();
      const q = localQuery.trim();
      if (!q || status === 'planning' || status === 'executing') return;

      // Cancel any in-flight request
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      dispatch(setQuery(q));
      dispatch(queryStarted());

      try {
        const base = getBackendBaseUrl();
        const token = getToken();

        const resp = await fetch(`${base}/api/v1/query`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ query: q }),
          signal: controller.signal,
        });

        if (!resp.ok) {
          const text = await resp.text();
          dispatch(eventReceived({ type: 'error', payload: { message: text } }));
          return;
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';

          for (const part of parts) {
            let eventType = 'message';
            let dataLine = '';
            for (const line of part.split('\n')) {
              if (line.startsWith('event: ')) eventType = line.slice(7).trim();
              if (line.startsWith('data: ')) dataLine = line.slice(6).trim();
            }
            if (!dataLine) continue;
            let payload;
            try { payload = JSON.parse(dataLine); } catch { payload = dataLine; }
            dispatch(eventReceived({ type: eventType, payload }));
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          dispatch(eventReceived({ type: 'error', payload: { message: err.message } }));
        }
      }
    },
    [localQuery, status, dispatch],
  );

  const handleReset = () => {
    abortRef.current?.abort();
    dispatch(queryReset());
    setLocalQuery('');
  };

  const isLoading = status === 'planning' || status === 'executing';

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto px-4 pt-8 pb-6 space-y-6">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Search className="h-5 w-5 text-primary" />
          Aziron Query
        </h1>
        <p className="text-muted-foreground text-sm">
          Ask anything — specialist agents retrieve, compute, and synthesize an answer in real time.
        </p>
      </header>

      {/* Query input */}
      <form onSubmit={handleSubmit} className="relative">
        <input
          type="text"
          value={localQuery}
          onChange={(e) => setLocalQuery(e.target.value)}
          placeholder="Ask a question…"
          disabled={isLoading}
          className="w-full rounded-lg border bg-background px-4 py-3 pr-12 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!localQuery.trim() || isLoading}
          aria-label="Send query"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {/* Status + results */}
      {status !== 'idle' && (
        <section className="space-y-4 flex-1 overflow-y-auto">
          {query && (
            <p className="text-xs text-muted-foreground">
              Query: <span className="italic">&ldquo;{query}&rdquo;</span>
            </p>
          )}

          <QueryStatusBar status={status} events={events} />

          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {error.message ?? JSON.stringify(error)}
            </div>
          )}

          {answer && <AnswerView answer={answer} events={events} />}

          {status !== 'idle' && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              Start new query
            </button>
          )}
        </section>
      )}
    </div>
  );
}
