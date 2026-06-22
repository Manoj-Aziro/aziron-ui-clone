import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Github, ExternalLink, Settings } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { pulseApi } from '@/services/pulseApiService';

export default function Connectors() {
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    pulseApi
      .gitConnections()
      .then((res) => setConnections(res?.connections || []))
      .catch(() => setConnections([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">Connectors</h1>
        <p className="text-muted-foreground">
          Integrations that feed Pulse tickets and the autonomous fix agent.
        </p>
      </header>

      <article className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-muted">
              <Github className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold">GitHub</h2>
              <p className="text-sm text-muted-foreground">
                Connected repositories provide code context, issue sync, and PR creation.
              </p>
            </div>
          </div>
          <Button variant="outline" asChild>
            <Link to="/pulse">
              <Settings className="h-4 w-4" /> Manage in Pulse
            </Link>
          </Button>
        </div>

        <div className="mt-5 divide-y rounded-xl border">
          {loading ? (
            <div className="p-6 text-sm text-muted-foreground">Loading connections…</div>
          ) : connections.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No repositories connected yet. Open Pulse → Settings → Repositories to link a GitHub
              repository.
            </div>
          ) : (
            connections.map((c) => (
              <div key={c.id} className="flex items-center gap-3 p-4">
                <Github className="h-4 w-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{c.repo_full_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.provider || 'github'}
                    {c.default_branch ? ` · ${c.default_branch}` : ''}
                  </div>
                </div>
                {c.fix_enabled ? <Badge variant="secondary">fix</Badge> : null}
                {c.review_enabled ? <Badge variant="secondary">review</Badge> : null}
                {c.repo_full_name ? (
                  <a
                    href={`https://github.com/${c.repo_full_name}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : null}
              </div>
            ))
          )}
        </div>
      </article>

      <article className="rounded-2xl border bg-card p-6 shadow-sm opacity-70">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-muted text-sm font-bold">
            J
          </span>
          <div>
            <h2 className="text-lg font-semibold">Jira</h2>
            <p className="text-sm text-muted-foreground">
              Two-way ticket sync via the Aziron MCP service — coming in a later phase.
            </p>
          </div>
          <Badge variant="secondary" className="ml-auto">
            Planned
          </Badge>
        </div>
      </article>
    </section>
  );
}
