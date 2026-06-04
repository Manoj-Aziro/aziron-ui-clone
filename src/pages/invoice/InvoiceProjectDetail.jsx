import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, Edit, FileText, Loader2, Upload } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isArAdmin, useAuthUser } from '@/hooks/use-auth';
import { fetchProject, updateProject } from '@/redux/slices/projectSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { getErrorMessage } from '@/lib/getErrorMessage';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import DynamicMetadataViewer from '@/components/invoice/DynamicMetadataViewer';
import { ProjectTimeline } from '@/components/invoice/ProjectTimeline';
import { parseDecimalInput } from '@/lib/decimalInput';
import {
  toIsoDateStart,
  toInputDate,
  toOptionalDecimal,
  toOptionalNumber,
  toTrimmedString,
} from './shared/formValueTransforms';
import { getValidAccessToken } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const hasDisplayValue = (value) => value !== null && value !== undefined && value !== '';
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };

const PROJECT_DEFAULT_VALUES = {
  name: '',
  project_code: '',
  customer_id: '',
  billing_type: 'fixed_price',
  status: 'active',
  credit_period_days: 30,
  gst_applicable: false,
  gst_percentage: '18.00',
  description: '',
  start_date: '',
  end_date: '',
  estimated_hours: '',
  hourly_rate: '',
  fixed_price: '',
  project_manager: '',
  team_size: '',
  priority: 'medium',
};

const toCodeToken = (value) =>
  toTrimmedString(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

const createRandomCodeToken = (length = 4) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let token = '';

  for (let i = 0; i < length; i += 1) {
    token += chars[Math.floor(Math.random() * chars.length)];
  }

  return token;
};

const normalizeProjectCode = (value) =>
  toTrimmedString(value)
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 50);

const generateProjectCode = ({ projectName, customerName, randomToken }) => {
  const customerToken = toCodeToken(customerName).slice(0, 3) || 'CUS';
  const projectToken = toCodeToken(projectName).slice(0, 5) || 'PROJ';
  const suffixToken = toCodeToken(randomToken).slice(0, 4) || createRandomCodeToken(4);

  return `${customerToken}-${projectToken}-${suffixToken}`;
};

const normalizeProjectStatus = (project) => {
  if (project.status) return project.status;
  if (typeof project.is_active === 'boolean') {
    return project.is_active ? 'active' : 'inactive';
  }
  return 'active';
};

const buildProjectPayload = (formData) => {
  const isGstApplicable = Boolean(formData.gst_applicable);
  const payload = {
    name: toTrimmedString(formData.name),
    project_code: normalizeProjectCode(formData.project_code),
    customer_id: formData.customer_id,
    billing_type: formData.billing_type,
    status: formData.status,
    credit_period_days: toOptionalNumber(formData.credit_period_days) ?? 30,
    gst_applicable: isGstApplicable,
  };

  if (isGstApplicable) {
    const gstPercentage = toOptionalDecimal(formData.gst_percentage, MONEY_INPUT_OPTIONS);
    payload.gst_percentage = gstPercentage !== undefined ? Number(gstPercentage.toFixed(2)) : 18.0;
  } else {
    payload.gst_percentage = 0;
  }

  const startDate = toIsoDateStart(formData.start_date);
  const endDate = toIsoDateStart(formData.end_date);
  if (startDate) payload.start_date = startDate;
  if (endDate) payload.end_date = endDate;

  const estimatedHours = toOptionalNumber(formData.estimated_hours);
  const hourlyRate = toOptionalDecimal(formData.hourly_rate, MONEY_INPUT_OPTIONS);
  const fixedPrice = toOptionalDecimal(formData.fixed_price, MONEY_INPUT_OPTIONS);
  const teamSize = toOptionalNumber(formData.team_size);

  if (estimatedHours !== undefined) payload.estimated_hours = estimatedHours;
  if (hourlyRate !== undefined) payload.hourly_rate = hourlyRate;
  if (fixedPrice !== undefined) payload.fixed_price = fixedPrice;
  if (teamSize !== undefined) payload.team_size = Math.max(1, Math.trunc(teamSize));

  ['description', 'project_manager', 'priority'].forEach((field) => {
    const value = toTrimmedString(formData[field]);
    if (value) {
      payload[field] = value;
    }
  });

  return payload;
};

const DetailField = ({ label, value }) => (
  <div>
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="font-medium">{hasDisplayValue(value) ? value : '-'}</p>
  </div>
);

const VALID_TABS = new Set(['details', 'documents', 'timeline']);

export default function InvoiceProjectDetail() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const { currentProject } = useSelector((state) => state.project);
  const { allCustomers } = useSelector((state) => state.customer);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(VALID_TABS.has(tabFromUrl) ? tabFromUrl : 'details');
  const [selectedBillingType, setSelectedBillingType] = useState(
    PROJECT_DEFAULT_VALUES.billing_type
  );
  const [isGstApplicable, setIsGstApplicable] = useState(PROJECT_DEFAULT_VALUES.gst_applicable);
  const [isProjectCodeManuallyEdited, setIsProjectCodeManuallyEdited] = useState(false);
  const [projectCodeSuffix, setProjectCodeSuffix] = useState(() => createRandomCodeToken(4));

  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState(null);
  const [selectedDocId, setSelectedDocId] = useState(null);

  const sortedDocs = useMemo(() => {
    const byType = {};
    for (const doc of documents) {
      const type = doc.document_type ?? doc.documentType ?? 'Document';
      if (!byType[type]) byType[type] = [];
      byType[type].push(doc);
    }
    for (const type of Object.keys(byType)) {
      byType[type].sort((a, b) => (b.version ?? 0) - (a.version ?? 0));
    }
    return Object.values(byType).flat();
  }, [documents]);

  const timelineEntries = useMemo(() => {
    const projectCreatedAt =
      currentProject?.created_at ?? currentProject?.createdAt ?? currentProject?.start_date ?? null;
    const createdBy =
      currentProject?.created_by_name ??
      currentProject?.createdByName ??
      currentProject?.created_by ??
      currentProject?.createdBy ??
      authUser?.username ??
      'System';

    const createdEntry = projectCreatedAt
      ? [
          {
            id: `project-created-${projectId}`,
            projectId: String(projectId),
            userName: String(createdBy),
            timestamp: projectCreatedAt,
            changeType: 'created_manual',
            summary: 'Project created',
            version: null,
            changes: [],
          },
        ]
      : [];

    const documentEntries = documents.map((doc) => {
      const documentType = doc.document_type ?? doc.documentType ?? 'document';
      const fileName = doc.file_name ?? doc.fileName ?? 'Unknown file';
      const timestamp =
        doc.created_at ??
        doc.createdAt ??
        doc.updated_at ??
        doc.updatedAt ??
        new Date().toISOString();
      const userName =
        doc.created_by_name ??
        doc.createdByName ??
        doc.uploaded_by_name ??
        doc.uploadedByName ??
        doc.created_by ??
        doc.createdBy ??
        authUser?.username ??
        'System';

      return {
        id: `doc-${doc.id}`,
        projectId: String(projectId),
        userName: String(userName),
        timestamp,
        changeType: 'document_uploaded',
        summary: `Uploaded ${documentType}`,
        version: doc.version ?? null,
        documentRef: {
          type: documentType,
          fileName,
        },
        changes: [],
      };
    });

    return [...createdEntry, ...documentEntries].sort(
      (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
    );
  }, [documents, currentProject, authUser?.username, projectId]);

  const form = useForm({
    defaultValues: PROJECT_DEFAULT_VALUES,
  });

  const syncTabToUrl = useCallback(
    (tab) => {
      const next = new URLSearchParams();
      if (VALID_TABS.has(tab)) next.set('tab', tab);
      setSearchParams(next, { replace: true });
      setActiveTab(tab);
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (VALID_TABS.has(tabFromUrl)) {
      setActiveTab(tabFromUrl);
    }
  }, [tabFromUrl]);

  const handleTabChange = useCallback(
    (tab) => {
      syncTabToUrl(tab);
    },
    [syncTabToUrl]
  );

  useEffect(() => {
    if (!['documents', 'timeline'].includes(activeTab) || !projectId) return;
    let cancelled = false;
    setDocsLoading(true);
    setDocsError(null);
    (async () => {
      try {
        const token = await getValidAccessToken();
        const baseUrl = getBackendBaseUrl();
        const res = await fetch(
          `${baseUrl}/api/v1/ar/projects/${projectId}/documents?include_history=true`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? `Failed to load documents (${res.status})`);
        }
        const data = await res.json();
        if (!cancelled) {
          const docs = Array.isArray(data) ? data : (data.documents ?? data.data ?? []);
          setDocuments(docs);
          // Pre-select: first is_current doc, or highest version of first type
          const firstCurrent =
            docs.find((d) => d.is_current ?? d.isCurrent) ??
            [...docs].sort((a, b) => (b.version ?? 0) - (a.version ?? 0))[0];
          setSelectedDocId((prev) => prev ?? firstCurrent?.id ?? null);
        }
      } catch (err) {
        if (!cancelled) setDocsError(err.message);
      } finally {
        if (!cancelled) setDocsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, projectId]);

  useEffect(() => {
    const id = String(projectId ?? '').trim();
    if (!id) {
      navigate('/invoice-projects', { replace: true });
      return;
    }

    let cancelled = false;

    const loadProject = async () => {
      try {
        setIsLoading(true);
        setLoadError(null);

        const [projectAction, customersAction] = await Promise.all([
          dispatch(fetchProject(id)),
          dispatch(fetchAllCustomers()),
        ]);

        if (fetchProject.rejected.match(projectAction)) {
          throw projectAction.payload || projectAction.error;
        }

        // fetchAllCustomers may be condition-aborted when data is already cached.
        if (fetchAllCustomers.rejected.match(customersAction) && !customersAction.meta?.condition) {
          throw customersAction.payload || customersAction.error;
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(getErrorMessage(error, 'Failed to load project details'));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadProject();

    return () => {
      cancelled = true;
    };
  }, [dispatch, navigate, projectId]);

  const customer = useMemo(() => {
    if (!currentProject?.customer_id || !Array.isArray(allCustomers)) return null;
    return allCustomers.find((entry) => entry.id === currentProject.customer_id) || null;
  }, [allCustomers, currentProject?.customer_id]);

  const getCustomerNameById = (customerId) => {
    const matchedCustomer = allCustomers.find((entry) => entry.id === customerId);
    return matchedCustomer?.name || '';
  };

  const updateAutoProjectCode = (projectName, customerId) => {
    if (isProjectCodeManuallyEdited) return;

    const generatedCode = generateProjectCode({
      projectName,
      customerName: getCustomerNameById(customerId),
      randomToken: projectCodeSuffix,
    });

    form.setValue('project_code', generatedCode, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const openEditDialog = () => {
    const project = currentProject;
    if (!project?.id) {
      return;
    }

    const projectIsGstApplicable = Boolean(project.gst_applicable);
    form.reset({
      name: project.name || '',
      project_code: project.project_code || '',
      customer_id: project.customer_id || '',
      billing_type: project.billing_type || 'fixed_price',
      status: normalizeProjectStatus(project),
      credit_period_days: project.credit_period_days ?? 30,
      gst_applicable: projectIsGstApplicable,
      gst_percentage:
        project.gst_percentage !== null && project.gst_percentage !== undefined
          ? String(project.gst_percentage)
          : '18.00',
      description: project.description || '',
      start_date: toInputDate(project.start_date),
      end_date: toInputDate(project.end_date),
      estimated_hours: project.estimated_hours ?? '',
      hourly_rate: project.hourly_rate ?? '',
      fixed_price: project.fixed_price ?? '',
      project_manager: project.project_manager || '',
      team_size: project.team_size ?? '',
      priority: project.priority || 'medium',
    });
    setSelectedBillingType(project.billing_type || 'fixed_price');
    setIsGstApplicable(projectIsGstApplicable);
    setIsProjectCodeManuallyEdited(Boolean(project.project_code));
    setProjectCodeSuffix(createRandomCodeToken(4));
    setIsDialogOpen(true);
  };

  const onSubmit = async (data) => {
    if (!currentProject?.id) {
      toast.error('Project details are not available yet');
      return;
    }

    try {
      const payload = buildProjectPayload(data);
      await dispatch(updateProject({ id: currentProject.id, data: payload })).unwrap();
      await dispatch(fetchProject(String(currentProject.id))).unwrap();
      toast.success('Project updated successfully');
      setIsDialogOpen(false);
    } catch (error) {
      const apiMsg = error?.error || error?.message || (typeof error === 'string' ? error : null);
      toast.error(apiMsg || 'Failed to save project');
    }
  };

  if (isLoading) {
    return (
      <section className="flex min-h-[50vh] items-center justify-center px-4 py-6 lg:px-8">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading project details...</p>
        </div>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="space-y-4 px-4 py-6 lg:px-8">
        <Button variant="ghost" onClick={() => navigate('/invoice-projects')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Projects
        </Button>
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          {loadError}
        </div>
      </section>
    );
  }

  const project = currentProject;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <Button variant="ghost" onClick={() => navigate('/invoice-projects')}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Projects
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {project?.name || 'Project Details'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Project details and documents. Upload contracts to compare extracted data with this
            record.
          </p>
        </div>
        {userIsArAdmin && project?.id ? (
          <div className="flex gap-2">
            <Button asChild>
              <Link to={`/invoice-projects/${project.id}/upload`}>
                <Upload className="mr-2 h-4 w-4" />
                Upload document
              </Link>
            </Button>
            <Button variant="outline" onClick={openEditDialog}>
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Button>
          </div>
        ) : null}
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="details">Project details</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="mt-4">
          <div className="grid grid-cols-1 gap-4 rounded-lg border p-4 md:grid-cols-2">
            <DetailField label="Project Name" value={project?.name} />
            <DetailField label="Project Code" value={project?.project_code} />
            <div>
              <p className="text-sm text-muted-foreground">Customer</p>
              {customer?.id ? (
                <Link
                  className="font-medium text-primary hover:underline"
                  to={`/invoice-customers/${customer.id}`}
                >
                  {customer.name}
                </Link>
              ) : (
                <p className="font-medium">{project?.customer?.name || '-'}</p>
              )}
            </div>
            <DetailField
              label="Billing Type"
              value={
                project?.billing_type === 'time_and_material' ? 'Time & Material' : 'Fixed Price'
              }
            />
            <DetailField label="Status" value={project?.status} />
            <DetailField label="Credit Period (Days)" value={project?.credit_period_days} />
            <DetailField
              label="GST"
              value={project?.gst_applicable ? `Yes (${project?.gst_percentage || 0}%)` : 'No'}
            />
            <DetailField label="Priority" value={project?.priority} />
            <DetailField label="Start Date" value={project?.start_date} />
            <DetailField label="End Date" value={project?.end_date} />
            <DetailField label="Project Manager" value={project?.project_manager} />
          </div>
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          {docsLoading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm">Loading documents…</span>
            </div>
          ) : docsError ? (
            <div className="py-8 text-center text-sm text-destructive">{docsError}</div>
          ) : documents.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
              <FileText className="h-8 w-8" />
              <p className="text-sm">No documents yet.</p>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/invoice-projects/${projectId}/upload`}>Upload documents</Link>
              </Button>
            </div>
          ) : (
            <div className="grid h-[calc(100svh-20rem)] grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">
              {/* Document list */}
              <div className="flex flex-col gap-1 rounded-lg border border-border p-2 overflow-y-auto h-full min-h-0">
                {sortedDocs.map((doc) => {
                  const isSelected = doc.id === selectedDocId;
                  const docType = doc.document_type ?? doc.documentType ?? 'Document';
                  const fileName = doc.file_name ?? doc.fileName ?? '';
                  const fileSize = doc.file_size ?? doc.fileSize;
                  const status = doc.extraction_status ?? doc.extractionStatus ?? 'pending';
                  const isCurrent = doc.is_current ?? doc.isCurrent ?? false;
                  const createdAt = doc.created_at ?? doc.createdAt;
                  const statusColors = {
                    completed:
                      'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
                    extracting: 'bg-blue-100 text-blue-700',
                    processing: 'bg-blue-100 text-blue-700',
                    pending: 'bg-yellow-100 text-yellow-700',
                    failed: 'bg-red-100 text-red-700',
                  };
                  const fmtBytes = (b) => {
                    if (!b) return '';
                    if (b < 1024) return `${b} B`;
                    if (b < 1048576) return `${Math.round(b / 1024)} KB`;
                    return `${(b / 1048576).toFixed(1)} MB`;
                  };
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full text-left rounded-md px-3 py-2.5 transition-colors ${
                        isSelected
                          ? 'bg-primary/10 border border-primary/30'
                          : 'hover:bg-muted/50 border border-transparent'
                      }`}
                    >
                      {/* Type + version + current badge + status */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-foreground shrink-0">
                            {docType}
                          </span>
                          {doc.version != null && (
                            <span className="text-[10px] font-mono bg-muted px-1 rounded text-muted-foreground shrink-0">
                              v{doc.version}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-primary/10 text-primary font-medium shrink-0 leading-none">
                              current
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full shrink-0 ${
                            statusColors[status] ?? statusColors.pending
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      {/* Filename */}
                      <p className="text-[11px] text-muted-foreground truncate mt-1">{fileName}</p>
                      {/* File size + date */}
                      <div className="flex items-center gap-3 mt-0.5">
                        {fileSize ? (
                          <span className="text-[10px] text-muted-foreground">
                            {fmtBytes(fileSize)}
                          </span>
                        ) : null}
                        {createdAt ? (
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Document detail */}
              <div className="overflow-y-auto h-full min-h-0">
                {(() => {
                  const doc = documents.find((d) => d.id === selectedDocId);
                  if (!doc)
                    return (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        Select a document to view details.
                      </div>
                    );
                  const status = doc.extraction_status ?? doc.extractionStatus ?? 'pending';
                  const isLoading = ['pending', 'extracting', 'processing'].includes(status);
                  const fileInfo = {
                    id: doc.id,
                    projectId,
                    documentType: doc.document_type ?? doc.documentType,
                    fileName: doc.file_name ?? doc.fileName,
                    fileSize: doc.file_size ?? doc.fileSize,
                    mimeType: doc.mime_type ?? doc.mimeType,
                    version: doc.version,
                    azironCollectionId: doc.aziron_collection_id ?? doc.azironCollectionId,
                    azironFileMetadataId: doc.aziron_file_metadata_id ?? doc.azironFileMetadataId,
                    extractionStatus: status,
                    createdAt: doc.created_at ?? doc.createdAt,
                  };
                  return (
                    <DynamicMetadataViewer
                      fileInfo={fileInfo}
                      metadata={doc.extracted_metadata ?? doc.extractedMetadata ?? {}}
                      loading={isLoading}
                    />
                  );
                })()}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="timeline" className="mt-4">
          {docsLoading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm">Loading timeline…</span>
            </div>
          ) : docsError ? (
            <div className="py-8 text-center text-sm text-destructive">{docsError}</div>
          ) : (
            <ProjectTimeline projectId={String(projectId)} entries={timelineEntries} />
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
            <DialogDescription>
              Set project details to associate invoices with customers and teams.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="customer_id"
                  rules={{ required: 'Customer is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Customer *</FormLabel>
                      <FormControl>
                        <EntitySearchSelect
                          value={field.value}
                          onValueChange={(value) => {
                            field.onChange(value);
                            updateAutoProjectCode(form.getValues('name'), value);
                          }}
                          placeholder="Select customer"
                          searchPlaceholder="Search customer..."
                          emptyText="No customers found"
                          options={allCustomers.map((entry) => ({
                            value: entry.id,
                            label: entry.name,
                          }))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="name"
                  rules={{
                    required: 'Project name is required',
                    minLength: { value: 2, message: 'Name must be at least 2 characters' },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project Name *</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Project name"
                          onChange={(event) => {
                            const nextName = event.target.value;
                            field.onChange(nextName);
                            updateAutoProjectCode(nextName, form.getValues('customer_id'));
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="project_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project Code *</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="PROJ-2026-001"
                          onChange={(event) => {
                            const normalizedCode = normalizeProjectCode(event.target.value);

                            if (normalizedCode) {
                              field.onChange(normalizedCode);
                              setIsProjectCodeManuallyEdited(true);
                              return;
                            }

                            setIsProjectCodeManuallyEdited(false);
                            const regeneratedCode = generateProjectCode({
                              projectName: form.getValues('name'),
                              customerName: getCustomerNameById(form.getValues('customer_id')),
                              randomToken: projectCodeSuffix,
                            });
                            field.onChange(regeneratedCode);
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="billing_type"
                  rules={{ required: 'Billing type is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Billing Type *</FormLabel>
                      <Select
                        onValueChange={(value) => {
                          field.onChange(value);
                          setSelectedBillingType(value);
                        }}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select billing type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="fixed_price">Fixed Price</SelectItem>
                          <SelectItem value="time_and_material">Time & Material</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  rules={{ required: 'Status is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="on_hold">On Hold</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="credit_period_days"
                  rules={{
                    required: 'Credit period is required',
                    min: { value: 1, message: 'Must be at least 1 day' },
                  }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Credit Period (Days) *</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min="1" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="gst_applicable"
                  render={({ field }) => (
                    <FormItem className="col-span-2 flex flex-row items-center justify-between rounded-md border px-3 py-2">
                      <FormLabel>Apply GST</FormLabel>
                      <FormControl>
                        <Switch
                          checked={isGstApplicable}
                          onCheckedChange={(checked) => {
                            const nextValue = Boolean(checked);
                            setIsGstApplicable(nextValue);
                            field.onChange(nextValue);
                            if (nextValue) {
                              const existingGstPercentage = toTrimmedString(
                                form.getValues('gst_percentage')
                              );
                              if (!existingGstPercentage) {
                                form.setValue('gst_percentage', '18.00');
                              }
                            } else {
                              form.unregister('gst_percentage');
                              form.clearErrors('gst_percentage');
                            }
                          }}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                {isGstApplicable && (
                  <FormField
                    control={form.control}
                    name="gst_percentage"
                    rules={{
                      required: 'GST percentage is required',
                      validate: (value) => {
                        const trimmedValue = toTrimmedString(value);
                        if (!trimmedValue) return 'GST percentage is required';
                        if (!/^\d{1,2}([.,]\d{1,2})?$/.test(trimmedValue)) {
                          return 'Enter up to 2 digits and 2 decimals (e.g. 18.00)';
                        }
                        const parsedValue = parseDecimalInput(trimmedValue, MONEY_INPUT_OPTIONS);
                        if (
                          !Number.isFinite(parsedValue) ||
                          parsedValue <= 0 ||
                          parsedValue > 99.99
                        ) {
                          return 'GST percentage must be between 0.01 and 99.99';
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>GST Percentage *</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            inputMode="decimal"
                            placeholder="18.00"
                            onChange={(event) => {
                              const nextValue = event.target.value;
                              if (!nextValue || /^\d{0,2}([.,]\d{0,2})?$/.test(nextValue)) {
                                field.onChange(nextValue);
                              }
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="start_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start Date</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="end_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>End Date</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {selectedBillingType === 'time_and_material' ? (
                  <FormField
                    control={form.control}
                    name="hourly_rate"
                    rules={{
                      validate: (value) => {
                        if (!value) return true;
                        const num = parseDecimalInput(value, MONEY_INPUT_OPTIONS);
                        if (Number.isNaN(num) || num <= 0) {
                          return 'Hourly rate must be a positive number';
                        }
                        return true;
                      },
                    }}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Hourly Rate</FormLabel>
                        <FormControl>
                          <Input {...field} type="text" inputMode="decimal" placeholder="85.00" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : null}

                <FormField
                  control={form.control}
                  name="project_manager"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project Manager</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Project manager name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Update</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
