import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import PropTypes from 'prop-types';
import {
  ArrowLeft,
  Upload,
  FileText,
  X,
  Check,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import DynamicMetadataViewer from '@/components/invoice/DynamicMetadataViewer';
import MetadataKeyValueEditor from '@/components/invoice/MetadataKeyValueEditor';
import { getValidAccessToken } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { DOCUMENT_TYPES, getDocumentTypeConfig } from '@/constants/documentTypeSchemas';
import { deleteProjectDocument } from '@/lib/projectDocuments';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { ProjectDocumentPreviewViewer } from '@/components/invoice/ProjectDocumentPreviewViewer';
import {
  saveFileToStorage,
  deleteFileFromStorage,
  getFilesForProject,
  updateFileRecord,
} from '@/lib/projectFileStorage';
import { fetchProject } from '@/redux/slices/projectSlice';
import { cn } from '@/lib/utils';

const ACCEPT = '.pdf,.doc,.docx,.png,.jpg,.jpeg';
const MAX_FILE_SIZE_MB = 25;
const MAX_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const uploadPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  savedDocId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  documentType: PropTypes.string,
  fileName: PropTypes.string,
  fileSize: PropTypes.number,
  mimeType: PropTypes.string,
  docVersion: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  azironCollectionId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  azironFileMetadataId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  extractionStatus: PropTypes.string,
  extractedMetadata: PropTypes.object,
  uploadError: PropTypes.string,
  createdAt: PropTypes.string,
});

function createUploadId() {
  return `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getProjectDocumentTypeLabel(typeId) {
  const type = getDocumentTypeConfig(typeId);
  return type?.shortLabel ?? typeId;
}

function buildProjectFileInfo(activeUpload, projectId, status) {
  return {
    id: activeUpload.savedDocId,
    projectId,
    documentType: activeUpload.documentType,
    fileName: activeUpload.fileName,
    fileSize: activeUpload.fileSize,
    mimeType: activeUpload.mimeType,
    version: activeUpload.docVersion,
    azironCollectionId: activeUpload.azironCollectionId,
    azironFileMetadataId: activeUpload.azironFileMetadataId,
    extractionStatus: status,
    createdAt: activeUpload.createdAt,
  };
}

function parseLiveMetadata(activeUpload, editMetadataMap) {
  if (editMetadataMap[activeUpload.id] === undefined) {
    return activeUpload.extractedMetadata ?? {};
  }

  try {
    return JSON.parse(editMetadataMap[activeUpload.id]);
  } catch {
    return activeUpload.extractedMetadata ?? {};
  }
}

async function uploadProjectDocument({ capturedFile, capturedType, projectId }) {
  const token = await getValidAccessToken();
  const baseUrl = getBackendBaseUrl();
  const form = new FormData();
  form.append('file', capturedFile, capturedFile.name);
  form.append('document_type', capturedType);

  const response = await fetch(`${baseUrl}/api/v1/ar/projects/${projectId}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Upload failed (${response.status})`);
  }

  const json = await response.json();
  return json.data?.id ?? null;
}

const applyPendingDocumentState = (upload, uploadId, serverDocId) =>
  upload.id === uploadId
    ? {
        ...upload,
        savedDocId: serverDocId,
        extractionStatus: 'pending',
        extractedMetadata: {},
      }
    : upload;

const applyPendingDocumentUpdate = (uploads, uploadId, serverDocId) =>
  uploads.map((upload) => applyPendingDocumentState(upload, uploadId, serverDocId));

const hydrateStoredUploads = (previousUploads, records) => {
  const existingIds = new Set(previousUploads.map((upload) => upload.id));
  const toAdd = records
    .filter((record) => !existingIds.has(record.id))
    .map((record) => ({
      id: record.id,
      file: new File([record.blob], record.fileName, { type: record.fileType }),
      fileName: record.fileName,
      documentType: record.documentType ?? '',
      savedDocId: record.savedDocId ?? null,
      extractionStatus: record.extractionStatus ?? null,
      extractedMetadata: {},
    }));

  return toAdd.length ? [...previousUploads, ...toAdd] : previousUploads;
};

const addSavedDocumentRecordIds = (previousIds, records) => {
  const next = new Set(previousIds);
  records.forEach((record) => {
    if (record.savedDocId) next.add(record.id);
  });
  return next;
};

const addIdToSet = (previousIds, id) => new Set([...previousIds, id]);

const removeIdFromSet = (previousIds, id) => {
  const next = new Set(previousIds);
  next.delete(id);
  return next;
};

const cleanupUnsavedUploads = (uploads, savedDocIds) => {
  uploads.forEach((upload) => {
    if (!savedDocIds.has(upload.id)) {
      deleteFileFromStorage(upload.id).catch(() => {});
    }
  });
};

const isPendingExtractionUpload = (upload) =>
  upload.savedDocId && ['pending', 'extracting', 'processing'].includes(upload.extractionStatus);

const applyExtractionDocumentState = ({ doc, item, newMetadata, newStatus, uploadId }) =>
  item.id === uploadId
    ? {
        ...item,
        extractionStatus: newStatus,
        extractedMetadata: newMetadata,
        // capture extra doc fields for metadata viewer
        docVersion: doc.version,
        fileSize: doc.file_size,
        mimeType: doc.mime_type,
        azironCollectionId: doc.aziron_collection_id,
        azironFileMetadataId: doc.aziron_file_metadata_id,
        createdAt: doc.created_at,
      }
    : item;

const applyExtractionDocumentUpdate = (uploads, uploadId, doc, newStatus, newMetadata) =>
  uploads.map((item) =>
    applyExtractionDocumentState({ doc, item, newMetadata, newStatus, uploadId })
  );

const applyUploadErrorState = (uploads, uploadId, errorMessage) =>
  uploads.map((upload) =>
    upload.id === uploadId ? { ...upload, uploadError: errorMessage } : upload
  );

const confirmExtractedProjectDocument = async ({ projectId, upload }) => {
  const token = await getValidAccessToken();
  const baseUrl = getBackendBaseUrl();
  const response = await fetch(
    `${baseUrl}/api/v1/ar/projects/${projectId}/documents/${upload.savedDocId}/confirm`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ metadata: upload.extractedMetadata ?? {} }),
    }
  );
  return response.ok;
};

const shouldAutoConfirmUpload = ({ autoConfirmIds, confirmedIds, upload }) =>
  upload.extractionStatus === 'completed' &&
  upload.savedDocId &&
  !confirmedIds.has(upload.id) &&
  !autoConfirmIds.has(upload.id);

function syncStoredExtractionState(uploadId, newStatus) {
  if (newStatus === 'completed' || newStatus === 'failed') {
    deleteFileFromStorage(uploadId).catch(() => {});
  } else {
    updateFileRecord(uploadId, { extractionStatus: newStatus });
  }
}

async function pollProjectDocumentExtraction({ baseUrl, projectId, setUploads, token, upload }) {
  try {
    const res = await fetch(
      `${baseUrl}/api/v1/ar/projects/${projectId}/documents/${upload.savedDocId}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return;
    const json = await res.json();
    const doc = json.data ?? json;
    const newStatus = doc.extraction_status ?? upload.extractionStatus;
    const newMetadata = doc.extracted_metadata ?? {};

    if (newStatus !== upload.extractionStatus) {
      setUploads((prev) =>
        applyExtractionDocumentUpdate(prev, upload.id, doc, newStatus, newMetadata)
      );
      syncStoredExtractionState(upload.id, newStatus);
    }
  } catch {
    // non-fatal
  }
}

function handleAutoConfirmResult({ autoConfirmIds, confirmed, setConfirmedIds, uploadId }) {
  if (confirmed) {
    setConfirmedIds((prev) => addIdToSet(prev, uploadId));
  } else {
    autoConfirmIds.delete(uploadId);
  }
}

function startAutoConfirmUpload({
  autoConfirmIds,
  confirmedIds,
  projectId,
  setConfirmedIds,
  upload,
}) {
  if (!shouldAutoConfirmUpload({ autoConfirmIds, confirmedIds, upload })) {
    return;
  }

  autoConfirmIds.add(upload.id);
  confirmExtractedProjectDocument({ projectId, upload })
    .then((confirmed) =>
      handleAutoConfirmResult({
        autoConfirmIds,
        confirmed,
        setConfirmedIds,
        uploadId: upload.id,
      })
    )
    .catch(() => {
      autoConfirmIds.delete(upload.id);
    });
}

async function startProjectDocumentUpload({
  capturedFile,
  capturedType,
  projectId,
  setSavedDocIds,
  setSavingIds,
  setUploads,
  uploadId,
}) {
  setSavingIds((prev) => addIdToSet(prev, uploadId));
  try {
    const serverDocId = await uploadProjectDocument({ capturedFile, capturedType, projectId });
    setUploads((prev) => applyPendingDocumentUpdate(prev, uploadId, serverDocId));
    updateFileRecord(uploadId, { savedDocId: serverDocId, extractionStatus: 'pending' });
    setSavedDocIds((prev) => addIdToSet(prev, uploadId));
    toast.success(`${getProjectDocumentTypeLabel(capturedType)} submitted for extraction.`);
  } catch (err) {
    setUploads((prev) => applyUploadErrorState(prev, uploadId, err.message));
    toast.error(`Upload failed: ${err.message}`);
  } finally {
    setSavingIds((prev) => removeIdFromSet(prev, uploadId));
  }
}

async function loadProjectForUpload({
  dispatch,
  id,
  navigate,
  project,
  setIsLoadingProject,
  shouldCancel,
}) {
  if (project) {
    setIsLoadingProject(false);
    return;
  }

  try {
    setIsLoadingProject(true);
    await dispatch(fetchProject(id)).unwrap();
  } catch (error) {
    console.error('Failed to load project:', error);
    if (!shouldCancel()) {
      navigate('/invoice-projects', { replace: true });
    }
  } finally {
    if (!shouldCancel()) {
      setIsLoadingProject(false);
    }
  }
}

async function restoreStoredProjectUploads({
  projectId,
  setSavedDocIds,
  setUploads,
  shouldCancel,
}) {
  const records = await getFilesForProject(String(projectId));
  if (shouldCancel() || !records.length) return;

  setUploads((prev) => hydrateStoredUploads(prev, records));
  setSavedDocIds((prev) => addSavedDocumentRecordIds(prev, records));
}

function getProgressBarClass({ failed, stepIdx, totalSteps }) {
  if (failed) {
    return 'bg-destructive';
  }

  if (stepIdx === totalSteps - 1) {
    return 'bg-green-500';
  }

  return 'bg-primary';
}

function getProgressStepTextClass({ failed, index, stepIdx, totalSteps }) {
  if (failed && index === stepIdx) {
    return 'text-destructive';
  }

  if (index < stepIdx || stepIdx === totalSteps - 1) {
    return 'text-primary';
  }

  if (index === stepIdx) {
    return 'text-foreground';
  }

  return 'text-muted-foreground';
}

function ActiveUploadExtractionPanel({
  activeUpload,
  confirmingIds,
  editMetadataMap,
  editModeIds,
  editorViewMap,
  handleRetryExtraction,
  handleSaveEdits,
  projectId,
  savedDocIds,
  savingIds,
  setEditMetadataMap,
  setEditModeIds,
  setEditorViewMap,
}) {
  const status = activeUpload.extractionStatus;
  const isSavedDoc = savedDocIds.has(activeUpload.id);

  if (!isSavedDoc) {
    if (savingIds.has(activeUpload.id)) {
      return (
        <div className="flex items-center gap-3 rounded-lg border border-border p-4 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span>Uploading document to server…</span>
        </div>
      );
    }

    if (activeUpload.uploadError) {
      return (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          <p className="font-medium">Upload failed</p>
          <p className="mt-1 text-xs">{activeUpload.uploadError}</p>
        </div>
      );
    }

    return null;
  }

  const fileInfo = buildProjectFileInfo(activeUpload, projectId, status);

  if (['pending', 'extracting', 'processing'].includes(status)) {
    return <DynamicMetadataViewer fileInfo={fileInfo} metadata={{}} loading={true} />;
  }

  if (status === 'failed') {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
        <p className="text-sm font-medium text-destructive">Extraction failed</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => handleRetryExtraction(activeUpload)}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Retry extraction
        </Button>
      </div>
    );
  }

  if (status !== 'completed') {
    return null;
  }

  const isConfirming = confirmingIds.has(activeUpload.id);
  const inEditMode = editModeIds.has(activeUpload.id);
  const currentJsonStr =
    editMetadataMap[activeUpload.id] ??
    JSON.stringify(activeUpload.extractedMetadata ?? {}, null, 2);
  const liveMetadata = parseLiveMetadata(activeUpload, editMetadataMap);
  const editorView = editorViewMap[activeUpload.id] ?? 'form';

  return (
    <div className="flex flex-col gap-3">
      <DynamicMetadataViewer
        fileInfo={fileInfo}
        metadata={liveMetadata}
        loading={false}
        editable={inEditMode}
        onMetadataChange={(newMetadata) =>
          setEditMetadataMap((prev) => ({
            ...prev,
            [activeUpload.id]: JSON.stringify(newMetadata, null, 2),
          }))
        }
      />

      {inEditMode && (
        <div className="flex flex-col gap-2 rounded-md border border-border p-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setEditorViewMap((prev) => ({
                  ...prev,
                  [activeUpload.id]: 'form',
                }))
              }
              className={cn(
                'rounded px-3 py-1 text-xs font-medium transition-colors',
                editorView === 'form'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted'
              )}
            >
              Form
            </button>
            <button
              type="button"
              onClick={() =>
                setEditorViewMap((prev) => ({
                  ...prev,
                  [activeUpload.id]: 'json',
                }))
              }
              className={cn(
                'rounded px-3 py-1 text-xs font-medium transition-colors',
                editorView === 'json'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted'
              )}
            >
              JSON
            </button>
          </div>

          {editorView === 'form' ? (
            <MetadataKeyValueEditor
              value={currentJsonStr}
              onChange={(newJson) =>
                setEditMetadataMap((prev) => ({
                  ...prev,
                  [activeUpload.id]: newJson,
                }))
              }
            />
          ) : (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs text-muted-foreground">
                Edit the extracted JSON directly. Changes apply when you confirm.
              </p>
              <textarea
                className="min-h-[200px] w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                value={currentJsonStr}
                onChange={(event) =>
                  setEditMetadataMap((prev) => ({
                    ...prev,
                    [activeUpload.id]: event.target.value,
                  }))
                }
                spellCheck={false}
              />
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            setEditModeIds((prev) => {
              const next = new Set(prev);
              if (inEditMode) {
                next.delete(activeUpload.id);
              } else {
                next.add(activeUpload.id);
              }
              return next;
            })
          }
        >
          {inEditMode ? 'Hide editor' : 'Edit / add details'}
        </Button>

        {inEditMode && editMetadataMap[activeUpload.id] !== undefined && (
          <Button
            type="button"
            disabled={isConfirming}
            onClick={() => handleSaveEdits(activeUpload)}
          >
            {isConfirming ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <Check className="mr-2 h-4 w-4" />
                Save changes
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

ActiveUploadExtractionPanel.propTypes = {
  activeUpload: uploadPropType,
  confirmingIds: PropTypes.instanceOf(Set),
  editMetadataMap: PropTypes.object,
  editModeIds: PropTypes.instanceOf(Set),
  editorViewMap: PropTypes.object,
  handleRetryExtraction: PropTypes.func,
  handleSaveEdits: PropTypes.func,
  projectId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  savedDocIds: PropTypes.instanceOf(Set),
  savingIds: PropTypes.instanceOf(Set),
  setEditMetadataMap: PropTypes.func,
  setEditModeIds: PropTypes.func,
  setEditorViewMap: PropTypes.func,
};

export default function InvoiceProjectUpload() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { currentProject, allProjects } = useSelector((state) => state.project);
  const [isLoadingProject, setIsLoadingProject] = useState(true);

  const project = useMemo(
    () =>
      currentProject?.id === String(projectId)
        ? currentProject
        : allProjects?.find((p) => String(p.id) === String(projectId)),
    [currentProject, allProjects, projectId]
  );

  const [uploads, setUploads] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [stagingType, setStagingType] = useState('');
  const [stagingFile, setStagingFile] = useState(null);
  const [stagingError, setStagingError] = useState(null);
  const [showAddSlot, setShowAddSlot] = useState(true);
  const [savedDocIds, setSavedDocIds] = useState(new Set());
  // Per-upload: IDs currently being POSTed to the backend
  const [savingIds, setSavingIds] = useState(new Set());
  // Per-upload: IDs whose metadata the user has confirmed/reviewed
  const [confirmedIds, setConfirmedIds] = useState(new Set());
  const [confirmingIds, setConfirmingIds] = useState(new Set());
  // map of upload.id → JSON string for user-editable metadata
  const [editMetadataMap, setEditMetadataMap] = useState({});
  const [editModeIds, setEditModeIds] = useState(new Set());
  // 'form' (default) | 'json' toggle per upload id
  const [editorViewMap, setEditorViewMap] = useState({});
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingIds, setDeletingIds] = useState(new Set());
  const fileInputRef = useRef(null);
  const autoConfirmRef = useRef(new Set());

  const activeUpload = uploads[activeIndex];
  const canPrev = activeIndex > 0;
  const canNext = activeIndex < uploads.length - 1;
  // Docs still being extracted (not yet in a terminal state)
  const pendingUploadCount = uploads.filter(
    (u) =>
      savedDocIds.has(u.id) &&
      !['completed', 'failed'].includes(u.extractionStatus) &&
      !u.uploadError
  ).length;
  // All uploads have reached a terminal state AND any auto-confirm POST has
  // completed — safe to leave. Gating on confirmedIds prevents navigating away
  // while the silent confirm request is still in-flight.
  const allDone =
    uploads.length > 0 &&
    uploads.every(
      (u) =>
        u.uploadError ||
        u.extractionStatus === 'failed' ||
        (u.extractionStatus === 'completed' && confirmedIds.has(u.id))
    );

  // Fetch project data on mount to handle hard refresh
  useEffect(() => {
    const id = String(projectId ?? '').trim();
    if (!id) {
      navigate('/invoice-projects', { replace: true });
      return;
    }

    let cancelled = false;

    loadProjectForUpload({
      dispatch,
      id,
      navigate,
      project,
      setIsLoadingProject,
      shouldCancel: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
  }, [dispatch, navigate, project, projectId]);

  // B9/B10: Rehydrate in-progress uploads from IndexedDB after a page refresh
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;

    restoreStoredProjectUploads({
      projectId,
      setSavedDocIds,
      setUploads,
      shouldCancel: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Cleanup IndexedDB on unmount for unsaved uploads
  useEffect(() => {
    return () => {
      cleanupUnsavedUploads(uploads, savedDocIds);
    };
  }, [uploads, savedDocIds]);

  // ── Polling for extraction status ─────────────────────────────────────────
  const pollRef = useRef(null);

  const pollExtractionStatus = useCallback(async () => {
    const pending = uploads.filter(isPendingExtractionUpload);
    if (pending.length === 0) return;

    let token;
    try {
      token = await getValidAccessToken();
    } catch {
      return;
    }

    const baseUrl = getBackendBaseUrl();

    await Promise.all(
      pending.map((upload) =>
        pollProjectDocumentExtraction({
          baseUrl,
          projectId,
          setUploads,
          token,
          upload,
        })
      )
    );
  }, [uploads, projectId]);

  useEffect(() => {
    const hasPending = uploads.some(isPendingExtractionUpload);
    if (hasPending) {
      pollRef.current = globalThis.setInterval(pollExtractionStatus, 3000);
    } else {
      globalThis.clearInterval(pollRef.current);
    }
    return () => globalThis.clearInterval(pollRef.current);
  }, [uploads, pollExtractionStatus]);

  // Auto-confirm when extraction completes — saves extracted metadata to the server silently
  useEffect(() => {
    uploads.forEach((upload) => {
      startAutoConfirmUpload({
        autoConfirmIds: autoConfirmRef.current,
        confirmedIds,
        projectId,
        setConfirmedIds,
        upload,
      });
    });
  }, [uploads, confirmedIds, projectId]);

  if (isLoadingProject) {
    return (
      <section className="flex min-h-[50vh] items-center justify-center px-4 py-6 lg:px-8">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading project...</p>
        </div>
      </section>
    );
  }

  if (!project) {
    return <Navigate to="/invoice-projects" replace />;
  }

  function resetStaging() {
    setStagingType('');
    setStagingFile(null);
    setStagingError(null);
  }

  function handleFileChange(fileList) {
    const file = fileList?.[0] ?? null;
    setStagingError(null);

    if (file && file.size > MAX_BYTES) {
      setStagingError(`${file.name} exceeds the ${MAX_FILE_SIZE_MB} MB limit.`);
      setStagingFile(null);
      return;
    }

    setStagingFile(file);
  }

  function commitStagingUpload() {
    setStagingError(null);
    if (!stagingType) {
      setStagingError('Select a document type before uploading.');
      return;
    }
    if (!stagingFile) {
      setStagingError('Choose a file to upload.');
      return;
    }

    setIsUploading(true);

    const uploadId = createUploadId();
    const capturedFile = stagingFile;
    const capturedType = stagingType;
    const entry = {
      id: uploadId,
      file: capturedFile,
      fileName: capturedFile.name,
      documentType: capturedType,
    };

    const afterStage = () => {
      const nextUploads = [...uploads, entry];
      setUploads(nextUploads);
      setActiveIndex(nextUploads.length - 1);
      resetStaging();
      setShowAddSlot(false);
      setIsUploading(false);
      startProjectDocumentUpload({
        capturedFile,
        capturedType,
        projectId,
        setSavedDocIds,
        setSavingIds,
        setUploads,
        uploadId,
      });
    };

    // Save to IndexedDB for persistence (non-fatal if it fails)
    saveFileToStorage(uploadId, capturedFile, {
      projectId: String(projectId),
      documentType: capturedType,
    })
      .then(afterStage)
      .catch(afterStage);
  }

  function removeUploadFromLocalState(
    upload,
    index = uploads.findIndex((u) => u.id === upload.id)
  ) {
    deleteFileFromStorage(upload.id).catch(() => {});

    const next = uploads.filter((u) => u.id !== upload.id);
    setUploads(next);
    setSavedDocIds((prev) => {
      const updated = new Set(prev);
      updated.delete(upload.id);
      return updated;
    });
    setConfirmedIds((prev) => {
      const updated = new Set(prev);
      updated.delete(upload.id);
      return updated;
    });
    setEditModeIds((prev) => {
      const updated = new Set(prev);
      updated.delete(upload.id);
      return updated;
    });
    setEditMetadataMap((prev) => {
      const updated = { ...prev };
      delete updated[upload.id];
      return updated;
    });
    setActiveIndex(Math.max(0, Math.min(activeIndex, next.length - 1, index)));
    if (next.length === 0) {
      setShowAddSlot(true);
    }
  }

  async function removeAt(index) {
    const removed = uploads[index];
    if (!removed) return;

    if (savingIds.has(removed.id)) {
      toast.error('Wait for the upload to finish before removing this file.');
      return;
    }

    setDeletingIds((prev) => new Set([...prev, removed.id]));

    try {
      if (removed.savedDocId) {
        await deleteProjectDocument(projectId, removed.savedDocId);
      }
    } catch (err) {
      toast.error(`Remove failed: ${err.message}`);
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(removed.id);
        return next;
      });
      return;
    }

    removeUploadFromLocalState(removed, index);
    setDeletingIds((prev) => {
      const updated = new Set(prev);
      updated.delete(removed.id);
      return updated;
    });
    if (removed.savedDocId) {
      toast.success(`${getProjectDocumentTypeLabel(removed.documentType)} removed`);
    }
  }

  function handleCancelClick() {
    if (pendingUploadCount > 0) {
      setDiscardDialogOpen(true);
      return;
    }
    navigate(`/invoice-projects/${project.id}`);
  }

  async function handleSaveEdits(upload) {
    if (!upload.savedDocId) return;
    if (editMetadataMap[upload.id] === undefined) return;

    let metadata;
    try {
      metadata = JSON.parse(editMetadataMap[upload.id]);
    } catch {
      toast.error('Invalid JSON — please fix the metadata before saving.');
      return;
    }

    setConfirmingIds((prev) => new Set([...prev, upload.id]));
    try {
      const token = await getValidAccessToken();
      const baseUrl = getBackendBaseUrl();
      const res = await fetch(
        `${baseUrl}/api/v1/ar/projects/${projectId}/documents/${upload.savedDocId}/confirm`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ metadata }),
        }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }

      // Sync edited metadata back so the viewer reflects changes.
      setUploads((prev) =>
        prev.map((u) => (u.id === upload.id ? { ...u, extractedMetadata: metadata } : u))
      );
      setEditModeIds((prev) => {
        const s = new Set(prev);
        s.delete(upload.id);
        return s;
      });
      toast.success('Changes saved.');
    } catch (err) {
      toast.error(err.message ?? 'Failed to save changes');
    } finally {
      setConfirmingIds((prev) => {
        const s = new Set(prev);
        s.delete(upload.id);
        return s;
      });
    }
  }

  async function handleRetryExtraction(upload) {
    if (!upload.savedDocId) return;
    try {
      const token = await getValidAccessToken();
      const baseUrl = getBackendBaseUrl();
      const res = await fetch(
        `${baseUrl}/api/v1/ar/projects/${projectId}/documents/${upload.savedDocId}/retry`,
        { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Retry failed (${res.status})`);
      }
      setUploads((prev) =>
        prev.map((u) => (u.id === upload.id ? { ...u, extractionStatus: 'pending' } : u))
      );
    } catch (err) {
      toast.error(err.message ?? 'Failed to retry extraction');
    }
  }

  async function handleDeleteDocument(upload) {
    if (!upload.savedDocId) return;
    setDeletingIds((prev) => new Set([...prev, upload.id]));
    try {
      await deleteProjectDocument(projectId, upload.savedDocId);
      removeUploadFromLocalState(upload);
      toast.success(`${getProjectDocumentTypeLabel(upload.documentType)} deleted`);
    } catch (err) {
      toast.error(`Delete failed: ${err.message}`);
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(upload.id);
        return next;
      });
    }
  }

  return (
    <section className="flex flex-col gap-4 overflow-y-auto px-4 py-6 lg:h-full lg:overflow-hidden lg:px-8">
      <div className="shrink-0">
        <Button variant="ghost" onClick={() => navigate(`/invoice-projects/${project.id}`)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to {project.name}
        </Button>
        <div className="mt-2">
          <h1 className="text-2xl font-semibold tracking-tight">Upload document</h1>
          <p className="text-sm text-muted-foreground">
            Add documents to {project.name}. Select a document type and upload files.
          </p>
        </div>
      </div>

      <div className="min-h-0 grid grid-cols-1 gap-4 lg:flex-1 lg:grid-cols-2 lg:gap-6">
        {/* Left Panel: Document Preview */}
        <Card className="flex min-h-0 flex-col overflow-hidden lg:h-full">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border py-3">
            <CardTitle className="text-sm font-semibold">Document preview</CardTitle>
            {uploads.length > 0 && !showAddSlot && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => {
                  resetStaging();
                  setShowAddSlot(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add more files
              </Button>
            )}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-4 p-6">
            {showAddSlot && (
              <div className="flex flex-col gap-4 rounded-lg border border-dashed border-border bg-muted/15 p-4">
                <div className="space-y-2">
                  <Label htmlFor="document-type-select">Document type</Label>
                  <Select value={stagingType} onValueChange={setStagingType}>
                    <SelectTrigger id="document-type-select">
                      <SelectValue placeholder="Select document type" />
                    </SelectTrigger>
                    <SelectContent className="max-h-[min(320px,60vh)]">
                      {DOCUMENT_TYPES.map((type) => (
                        <SelectItem key={type.id} value={type.id}>
                          <span className="flex flex-col gap-0.5 text-left">
                            <span className="font-medium">{type.displayLabel ?? type.label}</span>
                            <span className="text-xs font-normal text-muted-foreground">
                              {type.description}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Required before uploading a file.</p>
                </div>

                <div className="space-y-2">
                  <Label>File</Label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!stagingType}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <FileText className="mr-2 h-4 w-4" />
                      {stagingFile ? 'Change file' : 'Choose file'}
                    </Button>
                    {stagingFile ? (
                      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-background px-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {stagingFile.name}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => setStagingFile(null)}
                          aria-label="Clear selected file"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        PDF, Word, or images up to {MAX_FILE_SIZE_MB} MB
                      </p>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept={ACCEPT}
                    onChange={(e) => {
                      handleFileChange(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>

                {stagingError && (
                  <p className="text-sm text-destructive" role="alert">
                    {stagingError}
                  </p>
                )}

                <div className="flex justify-start">
                  <Button
                    type="button"
                    disabled={!stagingType || !stagingFile || isUploading}
                    onClick={commitStagingUpload}
                  >
                    {isUploading ? (
                      <>
                        <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Upload className="mr-2 h-4 w-4" />
                        Upload
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {uploads.length > 0 && (
              <div className="flex flex-1 flex-col gap-3">
                <div className="relative flex min-h-0 flex-1 flex-col rounded-lg border border-border bg-muted/20">
                  <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
                    <div className="flex flex-wrap items-center justify-center gap-2 px-1">
                      <Badge variant="secondary">
                        {getProjectDocumentTypeLabel(activeUpload.documentType)}
                      </Badge>
                      <span className="max-w-full truncate text-center text-sm font-medium">
                        {activeUpload.fileName}
                      </span>
                    </div>

                    {(savedDocIds.has(activeUpload.id) || savingIds.has(activeUpload.id)) && (
                      <UploadProgressBar
                        status={activeUpload.extractionStatus}
                        isSaving={savingIds.has(activeUpload.id)}
                      />
                    )}

                    <div className="min-h-0 flex-1 overflow-hidden">
                      <ProjectDocumentPreviewViewer
                        key={activeUpload.id}
                        upload={activeUpload}
                        className="h-full w-full"
                      />
                    </div>
                  </div>
                </div>

                {uploads.length > 1 && (
                  <div className="flex items-center justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canPrev}
                      onClick={() => setActiveIndex(activeIndex - 1)}
                    >
                      Previous
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      {activeIndex + 1} of {uploads.length}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canNext}
                      onClick={() => setActiveIndex(activeIndex + 1)}
                    >
                      Next
                    </Button>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    disabled={savingIds.has(activeUpload.id) || deletingIds.has(activeUpload.id)}
                    onClick={() => removeAt(activeIndex)}
                  >
                    {deletingIds.has(activeUpload.id) ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="mr-2 h-4 w-4" />
                    )}
                    {savingIds.has(activeUpload.id) ? 'Uploading...' : 'Remove this file'}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Panel: Extracted Data */}
        <Card className="flex min-h-0 flex-col overflow-hidden lg:h-full">
          <CardHeader className="shrink-0 border-b border-border py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">Extracted data</CardTitle>
              {activeUpload && (
                <Badge variant="outline" className="max-w-[200px] truncate text-xs font-normal">
                  {getProjectDocumentTypeLabel(activeUpload.documentType)} · {activeUpload.fileName}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Select a document type and file, then click Upload. Extraction begins immediately.
              Review the extracted fields, then edit or add details if needed.
            </p>
          </CardHeader>

          <CardContent className="min-h-0 flex-1 overflow-y-auto p-4">
            {uploads.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Select a document type, choose a file, and click Upload on the left. Extraction
                starts immediately and results will appear here for review.
              </p>
            ) : (
              <div className="space-y-4">
                {/* File card list */}
                <div>
                  <p className="text-sm font-medium">Document information</p>
                  <div className="mt-2 space-y-2">
                    {uploads.map((upload, idx) => (
                      <div
                        key={upload.id}
                        className={cn(
                          'flex items-center justify-between rounded-md border p-2 text-sm',
                          idx === activeIndex ? 'border-primary bg-primary/5' : 'border-border'
                        )}
                      >
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                          onClick={() => setActiveIndex(idx)}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="font-medium">{upload.fileName}</p>
                              <p className="text-xs text-muted-foreground">
                                {getProjectDocumentTypeLabel(upload.documentType)}
                              </p>
                            </div>
                          </div>
                          <ExtractionStatusBadge
                            status={upload.extractionStatus}
                            saved={savedDocIds.has(upload.id)}
                            uploading={savingIds.has(upload.id)}
                          />
                        </button>
                        <div className="flex items-center gap-2">
                          {upload.extractionStatus === 'completed' &&
                            savedDocIds.has(upload.id) && (
                              <button
                                type="button"
                                className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                disabled={deletingIds.has(upload.id)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteDocument(upload);
                                }}
                              >
                                {deletingIds.has(upload.id) ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Active upload extraction panel */}
                {activeUpload && (
                  <ActiveUploadExtractionPanel
                    activeUpload={activeUpload}
                    confirmingIds={confirmingIds}
                    editMetadataMap={editMetadataMap}
                    editModeIds={editModeIds}
                    editorViewMap={editorViewMap}
                    handleRetryExtraction={handleRetryExtraction}
                    handleSaveEdits={handleSaveEdits}
                    projectId={projectId}
                    savedDocIds={savedDocIds}
                    savingIds={savingIds}
                    setEditMetadataMap={setEditMetadataMap}
                    setEditModeIds={setEditModeIds}
                    setEditorViewMap={setEditorViewMap}
                  />
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="shrink-0 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={handleCancelClick}>
            Cancel
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {uploads.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {uploads.filter((u) => u.extractionStatus === 'completed').length} of{' '}
                {uploads.length} extracted
              </span>
            )}
            <Button
              type="button"
              disabled={!allDone}
              onClick={() => {
                toast.success('All documents saved to this project.');
                navigate(`/invoice-projects/${project.id}`, { replace: true });
              }}
            >
              <Check className="mr-2 h-4 w-4" />
              Done
            </Button>
          </div>
        </div>
      </div>

      {/* Discard Dialog */}
      <Dialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard unsaved documents?</DialogTitle>
            <DialogDescription>
              You have {pendingUploadCount} document{pendingUploadCount === 1 ? '' : 's'} still
              being processed. Your files are saved to the server and extraction will continue in
              the background.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscardDialogOpen(false)}>
              Stay and review
            </Button>
            <Button
              variant="default"
              onClick={() => {
                navigate(`/invoice-projects/${project.id}`);
              }}
            >
              Leave anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

// ─── UploadProgressBar ──────────────────────────────────────────────────────────────────

function UploadProgressBar({ status, isSaving }) {
  const steps = ['Uploading', 'Extracting', 'Processing', 'Complete'];

  let stepIdx = 0;
  if (isSaving) stepIdx = 0;
  else if (status === 'pending' || status === 'extracting') stepIdx = 1;
  else if (status === 'processing') stepIdx = 2;
  else if (status === 'completed') stepIdx = 3;

  const failed = status === 'failed';
  const pct = failed ? 100 : (stepIdx / (steps.length - 1)) * 100;
  const progressBarClass = getProgressBarClass({
    failed,
    stepIdx,
    totalSteps: steps.length,
  });

  return (
    <div className="px-1 py-1">
      <div className="relative mb-2 h-1 rounded-full bg-muted">
        <div
          className={cn(
            'absolute inset-y-0 left-0 rounded-full transition-all duration-700',
            progressBarClass
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between">
        {steps.map((label, i) => (
          <span
            key={label}
            className={cn(
              'text-[9px] font-medium',
              getProgressStepTextClass({
                failed,
                index: i,
                stepIdx,
                totalSteps: steps.length,
              })
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── ExtractionStatusBadge ────────────────────────────────────────────────────

UploadProgressBar.propTypes = {
  status: PropTypes.string,
  isSaving: PropTypes.bool,
};

function ExtractionStatusBadge({ status, saved, uploading }) {
  if (uploading) {
    return (
      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
        Uploading
      </span>
    );
  }
  if (!saved) return null;

  const map = {
    pending: {
      label: 'Pending',
      className: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    },
    processing: {
      label: 'Extracting',
      className: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    },
    completed: {
      label: 'Extracted',
      className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    },
    failed: {
      label: 'Failed',
      className: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    },
  };

  const entry = map[status] ?? { label: 'Saved', className: '' };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${entry.className}`}
    >
      {entry.label}
    </span>
  );
}

ExtractionStatusBadge.propTypes = {
  status: PropTypes.string,
  saved: PropTypes.bool,
  uploading: PropTypes.bool,
};
