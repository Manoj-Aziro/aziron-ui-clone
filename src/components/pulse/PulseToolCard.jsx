import { useMemo, useState } from 'react';
import { Braces, ChevronRight, FileCode2, NotebookPen, PencilLine } from 'lucide-react';
import { Streamdown } from 'streamdown';

import { cn } from '@/lib/utils';
import { diffStats } from '@/lib/pulseTimeline';

// Tool-call content cards for the Pulse timeline (per the approved prototype
// aziron-pulse-tool-call-content.html): file edits render as collapsible DIFF cards, read/list
// groups as a file-list card, and unparseable payloads as a JSON-viewer disclosure — raw JSON
// never renders as prose.

const CLIP_LINES = 14;

// One unified-diff line → tinted row. Hunk headers get the blue treatment, +/− get green/red.
function DiffLine({ line }) {
  const kind = line.startsWith('@@')
    ? 'hunk'
    : line.startsWith('+') && !line.startsWith('+++')
      ? 'add'
      : line.startsWith('-') && !line.startsWith('---')
        ? 'del'
        : 'ctx';
  return (
    <div
      className={cn(
        'whitespace-pre-wrap break-all px-3 leading-[1.75]',
        kind === 'add' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        kind === 'del' && 'bg-red-500/10 text-red-700 dark:text-red-300',
        kind === 'hunk' && 'bg-sky-500/10 font-bold text-sky-700 dark:text-sky-300',
        kind === 'ctx' && 'text-muted-foreground'
      )}
    >
      {line || ' '}
    </div>
  );
}

// Collapsible card: header row (icon · verb · path · ±stats · chevron) + a diff body that clips
// after CLIP_LINES with a "Show all" pill.
function EditCard({ edit, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [expanded, setExpanded] = useState(false);
  const lines = useMemo(() => (edit.diff ? String(edit.diff).split('\n') : []), [edit.diff]);
  const isMemory = edit.path?.includes('flow-memory');
  const Icon = isMemory ? NotebookPen : PencilLine;
  const clipped = !expanded && lines.length > CLIP_LINES;

  return (
    <div className="mt-1.5 overflow-hidden rounded-lg border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-primary/5"
      >
        <span className="grid h-5 w-5 flex-none place-items-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-3 w-3" />
        </span>
        <span className="whitespace-nowrap text-xs font-bold">{edit.tool || 'edit'}</span>
        <bdi
          className="min-w-0 truncate text-left font-mono text-[11px] text-sky-600 dark:text-sky-400"
          style={{ direction: 'rtl' }}
        >
          {edit.path}
        </bdi>
        <span className="ml-auto flex flex-none items-center gap-2 font-mono text-[10.5px]">
          {edit.adds ? (
            <b className="text-emerald-600 dark:text-emerald-400">+{edit.adds}</b>
          ) : null}
          {edit.dels ? <b className="text-red-600 dark:text-red-400">−{edit.dels}</b> : null}
          <ChevronRight
            className={cn(
              'h-3 w-3 text-muted-foreground transition-transform',
              open && 'rotate-90'
            )}
          />
        </span>
      </button>
      {open && lines.length ? (
        <div className="relative border-t">
          <div className="overflow-x-auto py-1 font-mono text-[11px]">
            {(clipped ? lines.slice(0, CLIP_LINES) : lines).map((ln, i) => (
              <DiffLine key={i} line={ln} />
            ))}
          </div>
          {clipped ? (
            <div className="flex justify-center bg-gradient-to-t from-card to-transparent pb-2 pt-1">
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="rounded-full border bg-card px-3 py-0.5 text-[11px] font-bold text-sky-600 shadow-sm dark:text-sky-400"
              >
                Show all {lines.length} lines
              </button>
            </div>
          ) : null}
        </div>
      ) : open ? (
        <div className="border-t px-3 py-2 text-[11px] text-muted-foreground">
          No diff body in this payload.
        </div>
      ) : null}
    </div>
  );
}

export function PulseEditCards({ edits = [] }) {
  if (!edits.length) return null;
  return (
    <div className="mt-1">
      {edits.map((e, i) => (
        <EditCard key={`${e.path}-${i}`} edit={e} defaultOpen={edits.length === 1} />
      ))}
    </div>
  );
}

// Read/list groups: file rows instead of markdown bullets (no chips, no backticks).
// Entries may be path strings, or {path, meta} objects whose meta (e.g. "+12 −3")
// replaces the group tag on that row. `total` > files.length notes the truncation.
export function PulseFileList({ files = [], tag = 'read', total }) {
  if (!files.length) return null;
  const shown = files.map((f) => (typeof f === 'string' ? { path: f } : f)).filter((f) => f?.path);
  const truncated = Number(total) > shown.length ? Number(total) - shown.length : 0;
  return (
    <div className="mt-1.5 overflow-hidden rounded-lg border bg-card">
      {shown.map((f, i) => (
        <div
          key={`${f.path}-${i}`}
          className="flex items-center gap-2 border-b px-3 py-1.5 text-[12px] last:border-b-0"
        >
          <FileCode2 className="h-3 w-3 flex-none text-emerald-600 dark:text-emerald-400" />
          <bdi
            className="min-w-0 truncate font-mono text-[11px] text-foreground/85"
            style={{ direction: 'rtl', textAlign: 'left' }}
          >
            {f.path}
          </bdi>
          <span className="ml-auto font-mono text-[10px] text-muted-foreground/70">
            {f.meta || tag}
          </span>
        </div>
      ))}
      {truncated > 0 ? (
        <div className="border-t px-3 py-1.5 text-[10.5px] text-muted-foreground">
          … and {truncated} more
        </div>
      ) : null}
    </div>
  );
}

// Lifecycle-event detail lines ("label: value") as a compact key/value table —
// the structured body for eventMeta "details" payloads (e.g. PR metadata, symbol counts).
export function PulseDetailList({ details = [] }) {
  if (!details.length) return null;
  return (
    <div className="mt-1.5 overflow-hidden rounded-lg border bg-card px-3 py-1.5">
      {details.map((line, i) => {
        const idx = line.indexOf(': ');
        const label = idx > 0 ? line.slice(0, idx) : '';
        const value = idx > 0 ? line.slice(idx + 2) : line;
        return (
          <div key={i} className="flex items-baseline gap-3 py-0.5 text-[11.5px]">
            {label ? (
              <span className="w-28 flex-none font-mono text-[10.5px] text-muted-foreground">
                {label}
              </span>
            ) : null}
            <span className="min-w-0 font-mono text-[11px] text-foreground/85 [overflow-wrap:anywhere]">
              {value}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Reasoning/directive text — D1+D3 from the approved prototype: a single thought renders as
// plain prose (the row header already carries its time); multi-thought groups get a faint
// per-thought timestamp gutter + a soft quote-bar per thought, so thinking cadence stays visible
// without bullet-list noise. A leading "**TASK/ASK/RESULT** — " (the extracted-JSON prefix)
// renders as a tag chip.
const TAG_RE = /^\*\*(TASK|ASK|RESULT)\*\*\s+—\s+/;

const THOUGHT_PROSE =
  'prose prose-sm max-w-none dark:prose-invert [overflow-wrap:anywhere] text-[12.5px] leading-relaxed text-foreground/85 ' +
  'prose-p:my-0 prose-p:text-[12.5px] prose-p:leading-relaxed prose-strong:text-foreground ' +
  'prose-code:text-[11px] prose-code:font-medium prose-code:break-all ' +
  "[&_code[data-streamdown='inline-code']]:bg-muted/60 [&_code[data-streamdown='inline-code']]:px-1 [&_code[data-streamdown='inline-code']]:py-0";

// Agent-reasoning code fences usually arrive WITHOUT a language tag, so Streamdown renders them
// unhighlighted (monochrome). Default a bare opening fence to `python` so reasoning snippets read with
// syntax colors. Fences that already declare a language are left untouched; closing fences (tracked by
// the open/close toggle) are never modified.
function withDefaultCodeLang(md, lang = 'python') {
  const s = String(md ?? '');
  if (!s.includes('```')) return s;
  let inFence = false;
  return s
    .split('\n')
    .map((line) => {
      const m = line.match(/^(\s*)(`{3,})\s*(\S*)\s*$/);
      if (!m) return line;
      if (!inFence) {
        inFence = true;
        return m[3] ? line : `${m[1]}${m[2]}${lang}`; // bare opening fence → default language
      }
      inFence = false; // closing fence — leave as-is
      return line;
    })
    .join('\n');
}

function ThoughtText({ text }) {
  const m = String(text).match(TAG_RE);
  const body = withDefaultCodeLang(m ? String(text).replace(TAG_RE, '') : text);
  return (
    <div className="flex min-w-0 items-start gap-2">
      {m ? (
        <span className="mt-0.5 flex-none rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-primary">
          {m[1]}
        </span>
      ) : null}
      <Streamdown className={cn('min-w-0 flex-1', THOUGHT_PROSE)}>{body}</Streamdown>
    </div>
  );
}

export function PulseThoughtList({ thoughts = [] }) {
  if (!thoughts.length) return null;
  const multi = thoughts.length > 1;
  const compactTime = (t) => String(t || '').replace(/\s?[AP]M$/i, '');
  return (
    <div className="mt-1.5 flex flex-col gap-2">
      {thoughts.map((t, i) => (
        <div key={i} className="flex items-start">
          {multi ? (
            <span className="w-[52px] flex-none pt-[3px] font-mono text-[9.5px] text-muted-foreground/75">
              {compactTime(t.time)}
            </span>
          ) : null}
          <div className={cn('min-w-0 flex-1', multi && 'border-l-2 border-primary/15 pl-2.5')}>
            <ThoughtText text={t.text} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Plan (E1 + E2 from the approved prototype) ──────────────────────────────────────────────
// E1: progress-bar checklist card — ✓ done items muted (NO strikethrough), the in-progress item
// highlighted with a tag, ○ pending. E2: the collapsed face — mini bar + count + current item.
// Todo content carries inline markdown incl. [`symbol`](path:line) links; the link targets are
// file refs (not URLs), so they split out and render as faint mono refs after the text.

function splitTodoRefs(content) {
  const refs = [];
  const text = String(content ?? '').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, target) => {
    if (/^https?:/i.test(target)) return m; // real links stay markdown
    refs.push(target);
    return label;
  });
  return { text, refs: [...new Set(refs)] };
}

// Short display form for a file ref: basename:line ("internal/workflow/workflow.go:704" → "workflow.go:704").
const shortRef = (r) => {
  const m = String(r).match(/([^/]+?)(:\d+)?$/);
  return m ? `${m[1]}${m[2] || ''}` : r;
};

const TODO_PROSE =
  'prose prose-sm max-w-none dark:prose-invert [overflow-wrap:anywhere] inline ' +
  'prose-p:my-0 prose-p:inline prose-p:text-[12.5px] prose-p:leading-relaxed ' +
  'prose-strong:text-foreground prose-code:text-[11px] prose-code:font-medium prose-code:break-all ' +
  "[&_code[data-streamdown='inline-code']]:bg-muted/60 [&_code[data-streamdown='inline-code']]:px-1 [&_code[data-streamdown='inline-code']]:py-0";

function TodoText({ content }) {
  const { text, refs } = useMemo(() => splitTodoRefs(content), [content]);
  return (
    <span className="min-w-0">
      <Streamdown className={TODO_PROSE}>{text}</Streamdown>
      {refs.length ? (
        <span className="ml-2 whitespace-nowrap font-mono text-[9.5px] text-sky-600/80 dark:text-sky-400/80">
          {refs.map(shortRef).join(' · ')}
        </span>
      ) : null}
    </span>
  );
}

const planProgress = (todos = []) => {
  const done = todos.filter((t) => t.status === 'completed').length;
  const current =
    todos.find((t) => t.status === 'in_progress') || todos.find((t) => t.status === 'pending');
  return { done, total: todos.length, current, allDone: done === todos.length && todos.length > 0 };
};

export function PulsePlanCard({ todos = [] }) {
  if (!todos.length) return null;
  const { done, total } = planProgress(todos);
  return (
    <div className="mt-1.5 overflow-hidden rounded-lg border bg-card">
      <div className="h-[3px] bg-muted">
        <div
          className={cn(
            'h-[3px] rounded-r',
            done === total ? 'bg-emerald-500' : 'bg-emerald-500/90'
          )}
          style={{ width: `${Math.round((done / Math.max(1, total)) * 100)}%` }}
        />
      </div>
      <div className="flex flex-col gap-px px-3 py-2">
        {todos.map((t, i) => {
          const isDone = t.status === 'completed';
          const isActive = t.status === 'in_progress';
          return (
            <div
              key={i}
              className={cn(
                'flex items-start gap-2.5 py-1 text-[12.5px] leading-relaxed',
                isDone && 'text-muted-foreground',
                isActive &&
                  '-mx-2 rounded-lg bg-primary/5 px-2 py-1.5 font-semibold text-foreground',
                !isDone && !isActive && 'text-foreground/75'
              )}
            >
              <span
                className={cn(
                  'flex-none pt-px font-mono text-[11px]',
                  isDone && 'font-extrabold text-emerald-500',
                  isActive && 'text-sky-500',
                  !isDone && !isActive && 'text-muted-foreground'
                )}
              >
                {isDone ? '✓' : isActive ? '◐' : '○'}
              </span>
              <span className="min-w-0">
                <TodoText content={t.content} />
                {isActive ? (
                  <span className="ml-2 align-[1px] font-mono text-[9px] font-extrabold tracking-wider text-sky-500">
                    IN PROGRESS
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// E2 — the Plan row's collapsed face: mini progress bar + n/m + the current item's text.
export function PulsePlanCollapsed({ todos = [] }) {
  if (!todos.length) return null;
  const { done, total, current, allDone } = planProgress(todos);
  return (
    <div className="mt-1 flex min-w-0 items-center gap-2">
      <span className="h-1 w-16 flex-none overflow-hidden rounded-full bg-muted">
        <span
          className="block h-full bg-emerald-500"
          style={{ width: `${Math.round((done / Math.max(1, total)) * 100)}%` }}
        />
      </span>
      <span
        className={cn(
          'flex-none font-mono text-[10px]',
          allDone ? 'text-emerald-500' : 'text-muted-foreground'
        )}
      >
        {done}/{total}
        {allDone ? ' ✓' : ''}
      </span>
      {!allDone && current ? (
        <span className="truncate text-[11.5px] text-sky-600 dark:text-sky-400">
          ◐ {splitTodoRefs(current.content).text.replace(/`/g, '')}
        </span>
      ) : null}
    </div>
  );
}

// Unparseable payload → tiny disclosure that opens a pretty JSON viewer (best-effort: tries
// JSON.parse for indentation; falls back to the raw text in a mono block).
export function PulseRawJson({ raw = '' }) {
  const [open, setOpen] = useState(false);
  const pretty = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }, [raw]);
  const kb = (raw.length / 1024).toFixed(1);
  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1 text-[10.5px] text-muted-foreground hover:bg-muted/40"
      >
        <Braces className="h-3 w-3" /> raw payload · {kb} KB
        <ChevronRight className={cn('h-3 w-3 transition-transform', open && 'rotate-90')} />
      </button>
      {open ? (
        <pre className="mt-1.5 max-h-72 overflow-auto rounded-lg border bg-muted/30 p-3 font-mono text-[10.5px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere] whitespace-pre-wrap">
          {pretty}
        </pre>
      ) : null}
    </div>
  );
}

export { diffStats };
