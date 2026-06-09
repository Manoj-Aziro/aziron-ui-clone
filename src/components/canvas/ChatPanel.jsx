import { useEffect, useRef, useState } from 'react';
import { Sparkles, FileEdit, Send, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { GENERATION_STATUS } from '@/constants/canvas-constants';
import ModelSelector from './ModelSelector';

function Edits({ edits }) {
  const [open, setOpen] = useState(false);
  if (!Array.isArray(edits) || edits.length === 0) return null;
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
      >
        <FileEdit className="h-3.5 w-3.5" />
        {edits.length} edit{edits.length === 1 ? '' : 's'} made
        <span className="text-[10px]">{open ? '▲' : '▼'}</span>
      </button>
      {open ? (
        <ul className="mt-2 space-y-1 border-l pl-3">
          {edits.map((e, i) => (
            <li key={i} className="text-xs">
              <span className="font-mono text-[11px] text-primary">{e.path}</span>
              {e.summary ? <span className="text-muted-foreground"> — {e.summary}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Bubble({ message }) {
  const isUser = message.role === 'user';
  let edits = message.edits;
  if (typeof edits === 'string') {
    try {
      edits = JSON.parse(edits);
    } catch {
      edits = null;
    }
  }
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
          isUser ? 'bg-primary text-primary-foreground' : 'border bg-card'
        }`}
      >
        {!isUser ? (
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
            <Sparkles className="h-3.5 w-3.5" /> Canvas
          </div>
        ) : null}
        <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        {!isUser ? <Edits edits={edits} /> : null}
      </div>
    </div>
  );
}

export default function ChatPanel({ messages, generationStatus, sending, onSend }) {
  const [value, setValue] = useState('');
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, generationStatus]);

  const busy = sending || generationStatus === GENERATION_STATUS.GENERATING;

  const submit = () => {
    const text = value.trim();
    if (!text || busy) return;
    onSend(text);
    setValue('');
  };

  return (
    <div className="flex h-full w-full flex-col border-r bg-background">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Chat</h2>
        <p className="text-xs text-muted-foreground">
          Describe changes and Canvas regenerates the dashboard.
        </p>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m) => (
          <Bubble key={m.id} message={m} />
        ))}
        {busy ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating…
          </div>
        ) : null}
      </div>

      <div className="border-t p-3">
        <div className="mb-2 flex items-center justify-between">
          <ModelSelector />
        </div>
        <div className="relative">
          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="e.g. Add a pie chart of revenue by product…"
            rows={2}
            className="resize-none pr-12"
            disabled={busy}
          />
          <Button
            size="icon"
            className="absolute bottom-2 right-2 h-8 w-8"
            onClick={submit}
            disabled={busy || !value.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
