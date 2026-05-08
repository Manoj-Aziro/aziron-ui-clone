import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getNotebookRunView } from '@/services/apiService';

export function RunReportView({ run }) {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!run?.run_name) return;
    setLoading(true);
    setError('');
    getNotebookRunView(run.run_name)
      .then((res) => setHtml(res.data))
      .catch(() => setError('Failed to load run report'))
      .finally(() => setLoading(false));
  }, [run?.run_name]);

  if (!run) return null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-sm gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading report…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full text-destructive text-sm">{error}</div>
    );
  }

  return (
    <iframe
      srcDoc={html}
      title={`Run: ${run.run_name}`}
      className="w-full h-full border-0"
      sandbox="allow-same-origin"
    />
  );
}
