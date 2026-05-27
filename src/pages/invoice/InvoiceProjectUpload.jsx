import { useState, useRef, useMemo, useEffect } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { ArrowLeft, Upload, FileText, X, Check, Plus, Trash2 } from 'lucide-react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ProjectDocumentPreviewViewer } from '@/components/invoice/ProjectDocumentPreviewViewer';
import { saveFileToStorage, deleteFileFromStorage } from '@/lib/projectFileStorage';
import { fetchProject } from '@/redux/slices/projectSlice';
import { cn } from '@/lib/utils';

const DOCUMENT_TYPES = [
  {
    id: 'PO',
    label: 'PO (Purchase Order)',
    shortLabel: 'PO',
    description: 'Official authorization from the client to initiate work and payments',
  },
  {
    id: 'MSA',
    label: 'MSA (Master Service Agreement)',
    shortLabel: 'MSA',
    description: 'Governs the overall legal and commercial relationship',
  },
  {
    id: 'SOW',
    label: 'SOW (Statement of Work)',
    shortLabel: 'SOW',
    description: 'Defines scope, deliverables, timelines, and ownership',
  },
  {
    id: 'Proposal',
    label: 'Proposal / Project Proposal',
    shortLabel: 'Proposal',
    description: 'Initial solution approach, estimation, and pricing',
  },
  {
    id: 'Quotation',
    label: 'Quotation / Pricing Sheet',
    shortLabel: 'Quotation',
    description: 'Commercial pricing details',
  },
  {
    id: 'Contract',
    label: 'Contract Agreement',
    shortLabel: 'Contract',
    description: 'Formal signed engagement contract',
  },
  {
    id: 'RateCard',
    label: 'Rate Card',
    shortLabel: 'Rate Card',
    description: 'Resource pricing structure',
  },
  {
    id: 'CR',
    label: 'Change Request (CR)',
    shortLabel: 'CR',
    description: 'Scope change approval document',
  },
  {
    id: 'NDA',
    label: 'NDA (Non-Disclosure Agreement)',
    shortLabel: 'NDA',
    description: 'Confidentiality agreement',
  },
  {
    id: 'SLA',
    label: 'Service Level Agreement (SLA)',
    shortLabel: 'SLA',
    description: 'Support and response commitments',
  },
  {
    id: 'Renewal',
    label: 'Renewal Agreement',
    shortLabel: 'Renewal',
    description: 'Agreement extension or renewal terms',
  },
];

const ACCEPT = '.pdf,.doc,.docx,.png,.jpg,.jpeg';
const MAX_FILE_SIZE_MB = 25;
const MAX_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

function createUploadId() {
  return `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getProjectDocumentTypeLabel(typeId) {
  const type = DOCUMENT_TYPES.find((t) => t.id === typeId);
  return type?.shortLabel ?? typeId;
}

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
  const [saveError, setSaveError] = useState(null);
  const [savedDocIds, setSavedDocIds] = useState(new Set());
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef(null);

  const activeUpload = uploads[activeIndex];
  const canPrev = activeIndex > 0;
  const canNext = activeIndex < uploads.length - 1;
  const pendingUploadCount = uploads.filter((u) => !savedDocIds.has(u.id)).length;
  const canSave = uploads.length > 0 && activeUpload;

  // Fetch project data on mount to handle hard refresh
  useEffect(() => {
    const id = String(projectId ?? '').trim();
    if (!id) {
      navigate('/invoice-projects', { replace: true });
      return;
    }

    let cancelled = false;

    const loadProject = async () => {
      if (!project) {
        try {
          setIsLoadingProject(true);
          await dispatch(fetchProject(id)).unwrap();
        } catch (error) {
          console.error('Failed to load project:', error);
          if (!cancelled) {
            navigate('/invoice-projects', { replace: true });
          }
        } finally {
          if (!cancelled) {
            setIsLoadingProject(false);
          }
        }
      } else {
        setIsLoadingProject(false);
      }
    };

    loadProject();

    return () => {
      cancelled = true;
    };
  }, [dispatch, navigate, project, projectId]);

  // Cleanup IndexedDB on unmount for unsaved uploads
  useEffect(() => {
    return () => {
      uploads.forEach((upload) => {
        if (!savedDocIds.has(upload.id)) {
          deleteFileFromStorage(upload.id).catch(() => {});
        }
      });
    };
  }, [uploads, savedDocIds]);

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

    const id = createUploadId();
    const entry = {
      id,
      file: stagingFile,
      fileName: stagingFile.name,
      documentType: stagingType,
    };

    // Save to IndexedDB for persistence
    saveFileToStorage(id, stagingFile)
      .then(() => {
        const nextUploads = [...uploads, entry];
        setUploads(nextUploads);
        setActiveIndex(nextUploads.length - 1);
        resetStaging();
        setShowAddSlot(false);
      })
      .catch(() => {
        // Non-fatal - file remains in memory
        const nextUploads = [...uploads, entry];
        setUploads(nextUploads);
        setActiveIndex(nextUploads.length - 1);
        resetStaging();
        setShowAddSlot(false);
      })
      .finally(() => {
        setIsUploading(false);
      });
  }

  function removeAt(index) {
    const removed = uploads[index];
    deleteFileFromStorage(removed.id).catch(() => {});
    const next = uploads.filter((_, i) => i !== index);
    setUploads(next);
    setActiveIndex(Math.max(0, Math.min(activeIndex, next.length - 1)));
    if (next.length === 0) {
      setShowAddSlot(true);
    }
  }

  function handleCancelClick() {
    if (pendingUploadCount > 0) {
      setDiscardDialogOpen(true);
      return;
    }
    navigate(`/invoice-projects/${project.id}`);
  }

  function handleSaveDocument() {
    setSaveError(null);

    if (!uploads.length || !activeUpload) {
      setSaveError('Upload at least one document before saving.');
      return;
    }

    setIsSaving(true);

    // Simulate async save operation
    setTimeout(() => {
      // TODO: Implement actual upload to backend
      // For now, just mark as saved and show success
      const docLabel = getProjectDocumentTypeLabel(activeUpload.documentType);
      toast.success(`${docLabel} uploaded to ${project.name}`, {
        description: `${activeUpload.fileName} saved successfully.`,
      });

      const nextSaved = new Set(savedDocIds);
      nextSaved.add(activeUpload.id);
      setSavedDocIds(nextSaved);

      const remaining = uploads.filter((u) => !nextSaved.has(u.id));
      if (remaining.length === 0) {
        toast.success('All documents saved to this project.');
        navigate(`/invoice-projects/${project.id}`, { replace: true });
        return;
      }

      const idx = uploads.findIndex((u) => u.id === remaining[0].id);
      if (idx >= 0) setActiveIndex(idx);

      setIsSaving(false);
    }, 500);
  }

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <Button variant="ghost" onClick={() => navigate(`/invoice-projects/${project.id}`)}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to {project.name}
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Upload document</h1>
        <p className="text-sm text-muted-foreground">
          Add documents to {project.name}. Select a document type and upload files.
        </p>
      </div>

      {saveError && (
        <Alert variant="destructive">
          <AlertTitle>Cannot save</AlertTitle>
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        {/* Left Panel: Document Preview */}
        <Card className="flex h-full min-h-[min(560px,70vh)] flex-col overflow-hidden lg:min-h-0">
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
                            <span className="font-medium">{type.label}</span>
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

                    <div className="h-[min(480px,55vh)] min-w-0 overflow-y-auto">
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
                    onClick={() => removeAt(activeIndex)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Remove this file
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Panel: Extracted Data */}
        <Card className="flex h-full min-h-[min(560px,70vh)] flex-col overflow-hidden lg:min-h-0">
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
              Select a document type, choose a file, and click Upload on the left. Extracted fields
              will appear here for review and editing. Use Add more files to upload additional
              documents in this project.
            </p>
          </CardHeader>

          <CardContent className="min-h-0 flex-1 overflow-y-auto p-4">
            {uploads.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Select a document type, choose a file, and click Upload on the left. Extracted
                fields will appear here for review and editing.
              </p>
            ) : (
              <div className="space-y-4">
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
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="font-medium">{upload.fileName}</p>
                            <p className="text-xs text-muted-foreground">
                              {getProjectDocumentTypeLabel(upload.documentType)}
                            </p>
                          </div>
                        </div>
                        {savedDocIds.has(upload.id) && (
                          <Badge variant="outline" className="text-xs">
                            Saved
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="shrink-0 border-t border-border pt-4">
        <div className="flex flex-col gap-2">
          {!canSave && uploads.length > 0 && (
            <p className="text-xs text-muted-foreground">Upload a document before you can save.</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="outline" onClick={handleCancelClick}>
              Cancel
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {uploads.length > 1 && savedDocIds.size > 0 && (
                <span className="text-xs text-muted-foreground">
                  {savedDocIds.size} of {uploads.length} saved
                </span>
              )}
              <Button type="button" disabled={!canSave || isSaving} onClick={handleSaveDocument}>
                {isSaving ? (
                  <>
                    <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="mr-2 h-4 w-4" />
                    Save document{uploads.length > 1 ? ' & continue' : ''}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Discard Dialog */}
      <Dialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Discard unsaved documents?</DialogTitle>
            <DialogDescription>
              You have {pendingUploadCount} unsaved document{pendingUploadCount !== 1 ? 's' : ''}.
              Leaving now will discard them.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscardDialogOpen(false)}>
              Keep editing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                // Cleanup unsaved uploads from IndexedDB
                uploads.forEach((upload) => {
                  if (!savedDocIds.has(upload.id)) {
                    deleteFileFromStorage(upload.id).catch(() => {});
                  }
                });
                navigate(`/invoice-projects/${project.id}`);
              }}
            >
              Discard & leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
