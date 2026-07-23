import { useMemo, useState } from 'react';
import { Activity, GitBranch, GitPullRequest, Play } from 'lucide-react';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { StatusPill } from '@/components/pulse/atoms';

const typeIcon = {
  repo: GitBranch,
  item: GitPullRequest,
  session: Play,
};

export default function PulseCommandPalette({
  open,
  onOpenChange,
  inbox = [],
  sessions = [],
  connections = [],
  onOpenItem,
  onOpenSession,
  onFilterRepo,
  onQueryChange,
  searching = false,
}) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const query = q.toLowerCase().trim();
    const repos = [...new Set(connections.map((c) => c.repo_full_name).filter(Boolean))]
      .filter((r) => !query || r.toLowerCase().includes(query))
      .slice(0, 6)
      .map((r) => ({
        kind: 'repo',
        id: `repo:${r}`,
        label: r,
        sub: 'filter board',
        action: () => onFilterRepo(r),
      }));
    const items = inbox
      .filter(
        (i) =>
          !query ||
          `${i.title || ''} ${i.repo_full_name || ''} ${i.external_id || ''} ${i.html_url || ''}`
            .toLowerCase()
            .includes(query)
      )
      .slice(0, 8)
      .map((i) => ({
        kind: 'item',
        id: i.id,
        label: i.title,
        sub: i.repo_full_name,
        action: () => onOpenItem(i),
      }));
    const sess = sessions
      .filter(
        (s) =>
          !query ||
          `${s.title || ''} ${s.session_type || ''} ${s.repo_full_name || ''} ${s.pr_number || ''} ${s.pr_url || ''}`
            .toLowerCase()
            .includes(query)
      )
      .slice(0, 8)
      .map((s) => ({
        kind: 'session',
        id: s.id,
        label: s.title,
        sub: s.session_type,
        status: s.status,
        action: () => onOpenSession(s),
      }));
    return [...repos, ...items, ...sess];
  }, [q, inbox, sessions, connections, onFilterRepo, onOpenItem, onOpenSession]);

  const run = (result) => {
    result.action();
    onOpenChange(false);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (results[active]) run(results[active]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Search Pulse</DialogTitle>
        <div className="border-b p-2">
          <Input
            autoFocus
            value={q}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQ(nextQuery);
              setActive(0);
              onQueryChange?.(nextQuery);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search repos, PRs, issues, sessions…"
            className="border-0 shadow-none focus-visible:ring-0"
          />
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {results.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              {searching ? 'Searching…' : 'No matches'}
            </div>
          ) : (
            results.map((result, index) => {
              const Icon = typeIcon[result.kind] || Activity;
              return (
                <button
                  key={result.id}
                  type="button"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => run(result)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm',
                    index === active && 'bg-muted'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{result.label}</span>
                  {result.status ? <StatusPill value={result.status} /> : null}
                  {result.sub ? (
                    <span className="ml-auto truncate text-xs text-muted-foreground">
                      {result.sub}
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
