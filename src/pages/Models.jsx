import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  listModels,
  getModelVersions,
  promoteModel,
  registerModel,
  listNotebooks,
  listWorkspaceModels,
  predictModel,
  deleteModel,
} from '@/services/apiService';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const STAGE_STYLES = {
  dev: 'bg-gray-100 text-gray-700',
  staging: 'bg-yellow-100 text-yellow-700',
  production: 'bg-green-100 text-green-700',
};

const STAGES = ['dev', 'staging', 'production'];

const modelPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  stage: PropTypes.string,
  version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  artifact_path: PropTypes.string,
  created_by: PropTypes.string,
  notebook_run: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  updated_at: PropTypes.string,
  promoted_at: PropTypes.string,
  created_at: PropTypes.string,
});

const versionPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  version: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  stage: PropTypes.string,
  framework: PropTypes.string,
  created_by: PropTypes.string,
  created_at: PropTypes.string,
});

function StageBadge({ stage }) {
  const cls = STAGE_STYLES[stage] ?? 'bg-gray-100 text-gray-700';
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium capitalize ${cls}`}>
      {stage}
    </span>
  );
}

StageBadge.propTypes = {
  stage: PropTypes.string,
};

function VersionHistoryContent({ loading, versions }) {
  if (loading) {
    return <p className="text-sm text-muted-foreground py-4">Loading&hellip;</p>;
  }

  if (versions.length === 0) {
    return <p className="text-sm text-muted-foreground py-4">No versions found.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2 pr-4">Version</th>
            <th className="py-2 pr-4">Stage</th>
            <th className="py-2 pr-4">Framework</th>
            <th className="py-2 pr-4">Created by</th>
            <th className="py-2">Created at</th>
          </tr>
        </thead>
        <tbody>
          {versions.map((v) => (
            <tr key={v.id} className="border-b last:border-0 hover:bg-muted/40">
              <td className="py-2 pr-4 font-mono">{v.version}</td>
              <td className="py-2 pr-4">
                <StageBadge stage={v.stage} />
              </td>
              <td className="py-2 pr-4">{v.framework || '—'}</td>
              <td className="py-2 pr-4">{v.created_by || '—'}</td>
              <td className="py-2">
                {v.created_at ? new Date(v.created_at).toLocaleString() : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

VersionHistoryContent.propTypes = {
  loading: PropTypes.bool,
  versions: PropTypes.arrayOf(versionPropType),
};

function VersionHistoryRow({ name, onClose }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getModelVersions(name)
      .then((res) => setVersions(res.data ?? []))
      .catch(() => toast.error('Failed to load version history'))
      .finally(() => setLoading(false));
  }, [name]);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Version history — {name}</DialogTitle>
        </DialogHeader>
        <VersionHistoryContent loading={loading} versions={versions} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

VersionHistoryRow.propTypes = {
  name: PropTypes.string,
  onClose: PropTypes.func,
};

function PredictDialog({ model, onClose }) {
  const [inputType, setInputType] = useState('text');
  const [inputValue, setInputValue] = useState('');
  const [stage, setStage] = useState(model.stage);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handlePredict = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      let parsed = inputValue;
      if (inputType !== 'text') {
        try {
          parsed = JSON.parse(inputValue);
        } catch {
          setError('Input must be valid JSON for non-text types.');
          return;
        }
      }
      const res = await predictModel(model.name, parsed, inputType, stage);
      setResult(res.data);
    } catch (e) {
      setError(e?.response?.data?.error ?? 'Prediction failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Run Prediction — {model.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex gap-3">
            <div className="flex-1">
              <label htmlFor="model-predict-input-type" className="text-sm font-medium">
                Input type
              </label>
              <select
                id="model-predict-input-type"
                className="mt-1 w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
                value={inputType}
                onChange={(e) => setInputType(e.target.value)}
              >
                <option value="text">text</option>
                <option value="tabular">tabular (JSON)</option>
                <option value="timeseries">timeseries (JSON)</option>
                <option value="image">image (base64 JSON)</option>
              </select>
            </div>
            <div className="flex-1">
              <label htmlFor="model-predict-stage" className="text-sm font-medium">
                Stage
              </label>
              <select
                id="model-predict-stage"
                className="mt-1 w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
                value={stage}
                onChange={(e) => setStage(e.target.value)}
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="model-predict-input" className="text-sm font-medium">
              Input
            </label>
            <textarea
              id="model-predict-input"
              className="mt-1 w-full rounded border border-input bg-background px-3 py-1.5 text-sm font-mono"
              rows={4}
              placeholder={inputType === 'text' ? 'Enter text…' : 'Paste JSON…'}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {result && (
            <div className="rounded bg-muted p-3 text-sm">
              <p>
                <span className="font-semibold">Predictions:</span>{' '}
                {JSON.stringify(result.predictions)}
              </p>
              {result.confidence != null && (
                <p>
                  <span className="font-semibold">Confidence:</span>{' '}
                  {JSON.stringify(result.confidence)}
                </p>
              )}
              <p>
                <span className="font-semibold">Model:</span> {result.model_name} v{result.version}{' '}
                ({result.stage})
              </p>
              <p>
                <span className="font-semibold">Framework:</span> {result.framework}
              </p>
              {result.run_id && (
                <p className="font-mono text-xs text-muted-foreground">Run ID: {result.run_id}</p>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={handlePredict} disabled={loading || !inputValue.trim()}>
            {loading ? 'Running…' : 'Predict'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

PredictDialog.propTypes = {
  model: modelPropType,
  onClose: PropTypes.func,
};

function DeleteConfirmDialog({ model, onClose, onSuccess }) {
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    setLoading(true);
    try {
      await deleteModel(model.name);
      toast.success(`Model "${model.name}" deleted`);
      onSuccess();
    } catch (e) {
      toast.error(e?.response?.data?.error ?? 'Failed to delete model');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete model — {model.name}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground py-2">
          This will permanently delete <span className="font-semibold">{model.name}</span> and all
          its versions. This action cannot be undone.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={loading}>
            {loading ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

DeleteConfirmDialog.propTypes = {
  model: modelPropType,
  onClose: PropTypes.func,
  onSuccess: PropTypes.func,
};

function PromoteDialog({ model, onClose, onSuccess }) {
  const nextStage = STAGES[STAGES.indexOf(model.stage) + 1] ?? null;
  const [toStage, setToStage] = useState(nextStage ?? 'staging');
  const [loading, setLoading] = useState(false);

  const handlePromote = async () => {
    setLoading(true);
    try {
      await promoteModel(model.name, model.stage, toStage);
      toast.success(`Promoted ${model.name} from ${model.stage} → ${toStage}`);
      onSuccess();
    } catch (err) {
      toast.error(err?.response?.data?.error ?? 'Promotion failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Promote model — {model.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <p className="text-sm text-muted-foreground">
            Current stage: <StageBadge stage={model.stage} />
          </p>
          <div>
            <label htmlFor="model-promote-stage" className="text-sm font-medium">
              Promote to stage
            </label>
            <select
              id="model-promote-stage"
              className="mt-1 block w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
              value={toStage}
              onChange={(e) => setToStage(e.target.value)}
            >
              {STAGES.filter((s) => s !== model.stage).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handlePromote} disabled={loading}>
            {loading ? 'Promoting…' : 'Promote'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

PromoteDialog.propTypes = {
  model: modelPropType,
  onClose: PropTypes.func,
  onSuccess: PropTypes.func,
};

const EMPTY_REGISTER_FORM = { name: '', artifact_path: '', notebook_run: '' };

function RegisterDialog({ onClose, onSuccess }) {
  const [notebooks, setNotebooks] = useState([]);
  const [selectedNotebook, setSelectedNotebook] = useState('');
  const [discoveredModels, setDiscoveredModels] = useState([]);
  const [scanDebug, setScanDebug] = useState({ scannedPaths: [], selectedPath: '' });
  const [checkedModels, setCheckedModels] = useState({});
  const [discovering, setDiscovering] = useState(false);
  const [form, setForm] = useState(EMPTY_REGISTER_FORM);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('manual'); // 'manual' | 'notebook'

  useEffect(() => {
    listNotebooks()
      .then((res) => setNotebooks(res.data?.notebooks ?? res.data ?? []))
      .catch(() => toast.error('Failed to load notebooks'));
  }, []);

  const handleNotebookChange = async (notebookId) => {
    setSelectedNotebook(notebookId);
    setDiscoveredModels([]);
    setScanDebug({ scannedPaths: [], selectedPath: '' });
    setCheckedModels({});
    if (!notebookId) return;
    setDiscovering(true);
    try {
      const res = await listWorkspaceModels(notebookId, { includeDebug: true });
      const payload = res.data ?? [];
      const files = Array.isArray(payload) ? payload : (payload.files ?? []);
      const scannedPaths = Array.isArray(payload?.scanned_paths) ? payload.scanned_paths : [];
      const selectedPath = typeof payload?.selected_path === 'string' ? payload.selected_path : '';
      setDiscoveredModels(files);
      setScanDebug({ scannedPaths, selectedPath });
      const checked = {};
      files.forEach((f) => {
        checked[f.artifact_path] = true;
      });
      setCheckedModels(checked);
    } catch (err) {
      toast.error(
        err?.response?.data?.error ?? 'Could not scan workspace models for this notebook'
      );
    } finally {
      setDiscovering(false);
    }
  };

  const toggleCheck = (path) => setCheckedModels((prev) => ({ ...prev, [path]: !prev[path] }));

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async () => {
    setLoading(true);
    try {
      if (mode === 'notebook') {
        const toRegister = discoveredModels.filter((f) => checkedModels[f.artifact_path]);
        if (toRegister.length === 0) {
          toast.error('Select at least one model to register');
          setLoading(false);
          return;
        }
        for (const file of toRegister) {
          await registerModel({
            name: file.name,
            artifact_path: file.artifact_path,
            notebook_run: selectedNotebook,
          });
        }
        toast.success(`Registered ${toRegister.length} model(s) at dev stage`);
      } else {
        if (!form.name.trim()) {
          toast.error('Name is required');
          setLoading(false);
          return;
        }
        await registerModel({
          name: form.name.trim(),
          artifact_path: form.artifact_path.trim() || undefined,
          notebook_run: form.notebook_run.trim() || undefined,
        });
        toast.success(`Model "${form.name}" registered at dev stage`);
      }
      onSuccess();
    } catch (err) {
      toast.error(err?.response?.data?.error ?? 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Register new model</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {/* Mode toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('notebook')}
              className={`flex-1 rounded border py-1.5 text-sm font-medium transition-colors ${mode === 'notebook' ? 'bg-primary text-primary-foreground border-primary' : 'border-input bg-background text-muted-foreground hover:bg-muted'}`}
            >
              From notebook
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`flex-1 rounded border py-1.5 text-sm font-medium transition-colors ${mode === 'manual' ? 'bg-primary text-primary-foreground border-primary' : 'border-input bg-background text-muted-foreground hover:bg-muted'}`}
            >
              Manual
            </button>
          </div>

          {mode === 'notebook' ? (
            <>
              <div>
                <Label htmlFor="reg-notebook-sel">Notebook</Label>
                <select
                  id="reg-notebook-sel"
                  className="mt-1 block w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
                  value={selectedNotebook}
                  onChange={(e) => handleNotebookChange(e.target.value)}
                >
                  <option value="">— select a notebook —</option>
                  {notebooks.map((nb) => (
                    <option key={nb.id} value={nb.name}>
                      {nb.name}
                    </option>
                  ))}
                </select>
              </div>

              {discovering && <p className="text-sm text-muted-foreground">Scanning workspace…</p>}

              {!discovering && selectedNotebook && discoveredModels.length === 0 && (
                <div className="space-y-1 rounded border border-input bg-muted/20 px-3 py-2">
                  <p className="text-sm text-muted-foreground">
                    No model artifacts found in this notebook's workspace.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Expected files under <span className="font-mono">model/</span> with extensions
                    like <span className="font-mono">.pkl</span>,{' '}
                    <span className="font-mono">.joblib</span>,{' '}
                    <span className="font-mono">.onnx</span>.
                  </p>
                  {scanDebug.selectedPath && (
                    <p className="text-xs text-muted-foreground break-all">
                      Checked path: <span className="font-mono">{scanDebug.selectedPath}</span>
                    </p>
                  )}
                  {scanDebug.scannedPaths.length > 1 && (
                    <p className="text-xs text-muted-foreground break-all">
                      Also checked fallback:{' '}
                      <span className="font-mono">{scanDebug.scannedPaths[1]}</span>
                    </p>
                  )}
                </div>
              )}

              {discoveredModels.length > 0 && (
                <div>
                  <Label className="mb-1 block">Discovered models — select to register</Label>
                  <div className="max-h-48 overflow-y-auto rounded border border-input divide-y">
                    {discoveredModels.map((f) => (
                      <label
                        key={f.artifact_path}
                        className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          checked={!!checkedModels[f.artifact_path]}
                          onChange={() => toggleCheck(f.artifact_path)}
                          className="h-4 w-4 rounded border-input"
                        />
                        <span className="flex-1 text-sm font-medium">{f.name}</span>
                        <span className="text-xs text-muted-foreground font-mono">
                          {f.artifact_path}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <Label htmlFor="reg-name">Name *</Label>
                <Input
                  id="reg-name"
                  value={form.name}
                  onChange={set('name')}
                  placeholder="e.g. sentiment-model"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="reg-artifact">Artifact path</Label>
                <Input
                  id="reg-artifact"
                  value={form.artifact_path}
                  onChange={set('artifact_path')}
                  placeholder="e.g. model/sentiment_model.pkl"
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="reg-nb-run">Notebook run ID</Label>
                <Input
                  id="reg-nb-run"
                  value={form.notebook_run}
                  onChange={set('notebook_run')}
                  placeholder="optional"
                  className="mt-1"
                />
              </div>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={loading || (mode === 'notebook' && !selectedNotebook)}
          >
            {loading ? 'Registering…' : 'Register'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

RegisterDialog.propTypes = {
  onClose: PropTypes.func,
  onSuccess: PropTypes.func,
};

function getModelTimestamp(model) {
  const updatedAt = model.updated_at || model.promoted_at || model.created_at;
  return updatedAt ? Date.parse(updatedAt) : 0;
}

function isNewerModelVersion(candidate, current) {
  if (!current) return true;

  const currentVersion = Number(current.version ?? 0);
  const nextVersion = Number(candidate.version ?? 0);
  if (nextVersion !== currentVersion) {
    return nextVersion > currentVersion;
  }

  return getModelTimestamp(candidate) > getModelTimestamp(current);
}

function getLatestModels(models) {
  const byName = new Map();

  for (const model of models) {
    const current = byName.get(model.name);
    if (isNewerModelVersion(model, current)) {
      byName.set(model.name, model);
    }
  }

  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export default function Models() {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState('');
  const [promoteTarget, setPromoteTarget] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [showRegister, setShowRegister] = useState(false);
  const [predictTarget, setPredictTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = () => {
    setLoading(true);
    listModels(stageFilter || undefined)
      .then((res) => setModels(res.data ?? []))
      .catch(() => toast.error('Failed to load models'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageFilter]);

  const latestModels = useMemo(() => getLatestModels(models), [models]);
  let modelsTableContent = (
    <table className="w-full text-sm">
      <thead className="bg-muted/50">
        <tr className="border-b text-left text-muted-foreground">
          <th className="px-4 py-3">Name</th>
          <th className="px-4 py-3">Version</th>
          <th className="px-4 py-3">Stage</th>
          <th className="px-4 py-3">Artifact path</th>
          <th className="px-4 py-3">User</th>
          <th className="px-4 py-3">Notebook ID</th>
          <th className="px-4 py-3">Updated at</th>
          <th className="px-4 py-3">Actions</th>
        </tr>
      </thead>
      <tbody>
        {latestModels.map((m) => (
          <tr key={m.id} className="border-b last:border-0 hover:bg-muted/40">
            <td className="px-4 py-3 font-medium">{m.name}</td>
            <td className="px-4 py-3 font-mono">{m.version}</td>
            <td className="px-4 py-3">
              <StageBadge stage={m.stage} />
            </td>
            <td className="px-4 py-3 max-w-[200px] truncate text-xs text-muted-foreground">
              {m.artifact_path || '—'}
            </td>
            <td className="px-4 py-3 max-w-[220px] truncate text-xs font-mono text-muted-foreground">
              {m.created_by || '—'}
            </td>
            <td className="px-4 py-3 max-w-[220px] truncate text-xs font-mono text-muted-foreground">
              {m.notebook_run ? (
                <a
                  href={`/notebooks/${encodeURIComponent(m.notebook_run)}`}
                  className="text-primary hover:underline"
                  title={m.notebook_run}
                >
                  {String(m.notebook_run).slice(-6)}
                </a>
              ) : (
                '—'
              )}
            </td>
            <td className="px-4 py-3 whitespace-nowrap">
              {m.updated_at || m.promoted_at || m.created_at
                ? new Date(m.updated_at || m.promoted_at || m.created_at).toLocaleString()
                : '—'}
            </td>
            <td className="px-4 py-3">
              <div className="flex gap-2">
                {STAGES.indexOf(m.stage) < STAGES.length - 1 && (
                  <Button size="sm" variant="outline" onClick={() => setPromoteTarget(m)}>
                    Promote
                  </Button>
                )}
                {(m.stage === 'staging' || m.stage === 'production') && (
                  <Button size="sm" variant="secondary" onClick={() => setPredictTarget(m)}>
                    Predict
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setHistoryTarget(m.name)}>
                  History
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget(m)}
                >
                  Delete
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  if (loading) {
    modelsTableContent = <p className="p-6 text-sm text-muted-foreground">Loading&hellip;</p>;
  } else if (latestModels.length === 0) {
    modelsTableContent = (
      <p className="p-6 text-sm text-muted-foreground">No models registered yet.</p>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Model Registry</h1>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="rounded border border-input bg-background px-3 py-1.5 text-sm"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">All stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => setShowRegister(true)}>
            + Register model
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border">{modelsTableContent}</div>

      {/* Promote dialog */}
      {promoteTarget && (
        <PromoteDialog
          model={promoteTarget}
          onClose={() => setPromoteTarget(null)}
          onSuccess={() => {
            setPromoteTarget(null);
            load();
          }}
        />
      )}

      {/* Version history dialog */}
      {historyTarget && (
        <VersionHistoryRow name={historyTarget} onClose={() => setHistoryTarget(null)} />
      )}

      {/* Register dialog */}
      {showRegister && (
        <RegisterDialog
          onClose={() => setShowRegister(false)}
          onSuccess={() => {
            setShowRegister(false);
            load();
          }}
        />
      )}

      {/* Predict dialog */}
      {predictTarget && (
        <PredictDialog model={predictTarget} onClose={() => setPredictTarget(null)} />
      )}

      {/* Delete confirm dialog */}
      {deleteTarget && (
        <DeleteConfirmDialog
          model={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onSuccess={() => {
            setDeleteTarget(null);
            load();
          }}
        />
      )}
    </div>
  );
}
