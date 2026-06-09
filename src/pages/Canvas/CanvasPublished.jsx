import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LayoutDashboard, Loader2 } from 'lucide-react';

import { canvasApi } from '@/services/canvasApiService';
import DashboardRenderer from '@/components/canvas/DashboardRenderer';

const parseSpec = (spec) => {
  if (!spec) return null;
  if (typeof spec === 'string') {
    try {
      return JSON.parse(spec);
    } catch {
      return null;
    }
  }
  return spec;
};

// Public read-only view of a published dashboard.
// This page is intentionally outside <RequireAuth> — it uses canvasApi.getPublished()
// which hits the unauthenticated /by-slug endpoint so anyone with the link can view it.
// The spec renders via DashboardRenderer (no pod / no live data), so it stays valid
// indefinitely even after the sandbox pod expires.
export default function CanvasPublished() {
  const { slug } = useParams();
  const [project, setProject] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    canvasApi
      .getPublished(slug)
      .then((res) => {
        if (!active) return;
        setProject(res?.data ?? res);
        setStatus('ready');
      })
      .catch(() => active && setStatus('error'));
    return () => {
      active = false;
    };
  }, [slug]);

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading dashboard…
      </div>
    );
  }

  if (status === 'error' || !project) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-medium">This dashboard isn&apos;t available.</p>
        <p className="text-xs text-muted-foreground">
          The link may be invalid, or the dashboard may have been unpublished.
        </p>
      </div>
    );
  }

  const spec = parseSpec(project.spec);

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-2">
          <LayoutDashboard className="h-5 w-5 text-primary" />
          <span className="text-sm font-semibold">{project.name || 'Published dashboard'}</span>
          <span className="rounded-full border bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
            Published
          </span>
          {project.published_data_at ? (
            <span className="text-xs text-muted-foreground">
              Data as of {new Date(project.published_data_at).toLocaleString()}
            </span>
          ) : null}
        </div>
        <a href="/" className="text-xs text-muted-foreground hover:text-foreground">
          Powered by Aziron Canvas
        </a>
      </header>
      <DashboardRenderer spec={spec} />
    </div>
  );
}
