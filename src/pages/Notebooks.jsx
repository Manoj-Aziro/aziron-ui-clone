import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { listNotebooks } from '@/services/apiService';
import { useAuthToken } from '@/hooks/use-auth';

import { NotebookList } from '@/components/notebooks/NotebookList';
import { JupyterPanel } from '@/components/notebooks/JupyterPanel';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function Notebooks() {
  const token = useAuthToken();
  const { notebookId } = useParams(); // may be a UUID or a name (legacy URL)
  const navigate = useNavigate();

  // Single source of truth: rows from /api/v1/notebooks/list, each shaped as
  // { id, name, size_bytes, created_at, updated_at } from the ds-service.
  const [notebooks, setNotebooks] = useState([]);
  const [loadingNotebooks, setLoadingNotebooks] = useState(false);
  const [jupyterNotebook, setJupyterNotebook] = useState(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const historyContainerRef = useRef(null);

  const fetchNotebooks = useCallback(async () => {
    setLoadingNotebooks(true);
    try {
      const res = await listNotebooks();
      const all = res.data?.notebooks ?? res.data ?? [];
      const filtered = (Array.isArray(all) ? all : []).filter(
        (nb) => !nb?.name?.includes('_cell_'),
      );
      setNotebooks(filtered);
    } catch {
      toast.error('Failed to load notebooks');
    } finally {
      setLoadingNotebooks(false);
    }
  }, []);

  useEffect(() => {
    fetchNotebooks();
  }, [fetchNotebooks]);

  const byId = useMemo(() => {
    const m = new Map();
    for (const nb of notebooks) if (nb?.id) m.set(nb.id, nb);
    return m;
  }, [notebooks]);
  const byName = useMemo(() => {
    const m = new Map();
    for (const nb of notebooks) if (nb?.name) m.set(nb.name, nb);
    return m;
  }, [notebooks]);

  // Resolve the URL param to a notebook row. The param may be a UUID
  // (preferred) or a legacy name. Always rewrite the URL to the UUID form.
  // If neither resolves, drop the param and present the empty state.
  useEffect(() => {
    if (!notebookId) {
      setJupyterNotebook(null);
      return;
    }
    if (loadingNotebooks) return;
    if (notebooks.length === 0) return;

    const nb = UUID_RE.test(notebookId)
      ? byId.get(notebookId)
      : byName.get(notebookId);

    if (nb) {
      setJupyterNotebook(nb);
      if (notebookId !== nb.id) {
        navigate(`/notebooks/${nb.id}`, { replace: true });
      }
    } else {
      setJupyterNotebook(null);
      navigate('/notebooks', { replace: true });
    }
  }, [notebookId, notebooks, byId, byName, navigate, loadingNotebooks]);

  const handleOpenInJupyter = (nb) => {
    setJupyterNotebook(nb);
    navigate(`/notebooks/${nb.id ?? nb.name}`);
  };

  // When a notebook is deleted from the sidebar, clear the editor and
  // navigate back to the empty state if the deleted notebook was open.
  const handleNotebookDeleted = (deletedName) => {
    if (!deletedName) return;
    const isOpen =
      jupyterNotebook?.name === deletedName || notebookId === deletedName;
    if (isOpen) {
      setJupyterNotebook(null);
      navigate('/notebooks', { replace: true });
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center border-b px-4 py-2 gap-4 shrink-0">
        <h1 className="font-semibold text-base">Notebooks</h1>
        <div className="ml-auto">
          <Button size="sm" variant="ghost" onClick={fetchNotebooks} className="h-8 gap-1 text-xs">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="w-56 shrink-0 border-r flex flex-col min-h-0">
          <div className={`flex flex-col min-h-0 ${isHistoryOpen ? 'h-[45%]' : 'flex-1'}`}>
            <NotebookList
              notebooks={notebooks}
              loading={loadingNotebooks}
              selectedName={jupyterNotebook?.name}
              onSelect={handleOpenInJupyter}
              onRefresh={fetchNotebooks}
              onEditInJupyter={handleOpenInJupyter}
              onDeleted={handleNotebookDeleted}
            />
          </div>
          <div
            ref={historyContainerRef}
            className={`${isHistoryOpen ? 'flex-1 min-h-0 border-t' : 'hidden'}`}
          />
        </div>

        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <JupyterPanel
            token={token}
            initialNotebook={jupyterNotebook}
            historyContainerRef={historyContainerRef}
            onHistoryOpenChange={setIsHistoryOpen}
          />
        </div>
      </div>
    </div>
  );
}
