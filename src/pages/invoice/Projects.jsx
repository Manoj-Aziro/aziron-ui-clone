import { useState, useEffect, useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Plus, Edit, Search, Download, Loader2, FileSpreadsheet } from 'lucide-react';
import { useForm } from 'react-hook-form';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import {
  fetchProjects,
  fetchAllProjects,
  createProject,
  updateProject,
  setPagination,
} from '@/redux/slices/projectSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
} from '@/components/ui/empty';
import { EntitySearchSelect } from '@/components/invoice/EntitySearchSelect';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { DataTablePagination } from '@/components/ui/pagination';
import { parseDecimalInput } from '@/lib/decimalInput';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { useAuthUser, isArAdmin } from '@/hooks/use-auth';
import { useCrudDialogState } from '@/hooks/useCrudDialogState';
import {
  toTrimmedString,
  toOptionalNumber,
  toOptionalDecimal,
  toIsoDateStart,
  toInputDate,
} from './shared/formValueTransforms';
import * as invoiceApi from '@/services/invoiceApiService';
import { generateCsv, downloadCsv, downloadExcel } from '@/utils/csvHelper';

const columnHelper = createColumnHelper();
const MONEY_INPUT_OPTIONS = { maxFractionDigits: 2 };
const DEFAULT_GST_PERCENTAGE = 18;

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

const resolveGstPercentage = (formData) => {
  if (formData.gst_applicable) {
    const gstPercentage = toOptionalDecimal(formData.gst_percentage, MONEY_INPUT_OPTIONS);
    return gstPercentage === undefined ? DEFAULT_GST_PERCENTAGE : Number(gstPercentage.toFixed(2));
  }

  return 0;
};

const addOptionalDateField = (payload, field, value) => {
  const normalizedValue = toIsoDateStart(value);
  if (normalizedValue) {
    payload[field] = normalizedValue;
  }
};

const addOptionalNumberField = (payload, field, value, normalize = (nextValue) => nextValue) => {
  const numberValue = toOptionalNumber(value);
  if (numberValue !== undefined) {
    payload[field] = normalize(numberValue);
  }
};

const addOptionalDecimalField = (payload, field, value) => {
  const decimalValue = toOptionalDecimal(value, MONEY_INPUT_OPTIONS);
  if (decimalValue !== undefined) {
    payload[field] = decimalValue;
  }
};

const addOptionalStringFields = (payload, formData, fields) => {
  fields.forEach((field) => {
    const value = toTrimmedString(formData[field]);
    if (value) {
      payload[field] = value;
    }
  });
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

  payload.gst_percentage = resolveGstPercentage(formData);
  addOptionalDateField(payload, 'start_date', formData.start_date);
  addOptionalDateField(payload, 'end_date', formData.end_date);
  addOptionalNumberField(payload, 'estimated_hours', formData.estimated_hours);
  addOptionalDecimalField(payload, 'hourly_rate', formData.hourly_rate);
  addOptionalDecimalField(payload, 'fixed_price', formData.fixed_price);
  addOptionalNumberField(payload, 'team_size', formData.team_size, (value) =>
    Math.max(1, Math.trunc(value))
  );
  addOptionalStringFields(payload, formData, ['description', 'project_manager', 'priority']);

  return payload;
};

const getExportProjects = (response) => {
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response)) return response;
  return [];
};

const getFilteredProjectSource = ({ allProjects, hasProjectSearch, projects }) => {
  if (!hasProjectSearch) return projects || [];
  if (allProjects.length > 0) return allProjects;
  return projects || [];
};

const renderProjectNameCell = (info) => {
  const projectId = info.row.original.id;
  const projectName = info.getValue();

  if (!projectId) {
    return <span className="font-medium">{projectName}</span>;
  }

  return (
    <Link
      to={`/invoice-projects/${encodeURIComponent(String(projectId))}`}
      className="font-medium text-primary hover:underline"
    >
      {projectName}
    </Link>
  );
};

const renderMutedDashCell = (info) => (
  <span className="text-muted-foreground">{info.getValue() || '-'}</span>
);

const renderProjectCustomerCell = (info, getCustomerNameById) => (
  <span className="text-muted-foreground">{getCustomerNameById(info.getValue()) || 'Unknown'}</span>
);

const renderProjectBillingTypeCell = (info) => (
  <span className="text-muted-foreground">
    {info.getValue() === 'time_and_material' ? 'Time & Material' : 'Fixed Price'}
  </span>
);

const renderProjectGstCell = (info) => {
  const isGstApplicable = info.getValue();
  const gstPercentage = info.row.original.gst_percentage;

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground">{isGstApplicable ? `${gstPercentage}%` : '-'}</span>
    </div>
  );
};

const statusBadgeClass = (status) => {
  if (status === 'active') return 'bg-green-500 text-white';
  if (status === 'completed') return 'bg-blue-500 text-white';
  if (status === 'on_hold') return 'bg-amber-500 text-white';
  return 'bg-gray-500 text-white';
};

const renderProjectStatusCell = (info) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(
      info.getValue()
    )}`}
  >
    {info.getValue() || 'inactive'}
  </span>
);

const renderProjectActionsCell = (props, onEdit) => (
  <div className="flex gap-2">
    <Button variant="ghost" size="sm" onClick={() => onEdit(props.row.original)}>
      <Edit className="h-4 w-4" />
    </Button>
  </div>
);

const createProjectColumns = ({ getCustomerNameById, onEdit, userIsArAdmin }) => {
  const columns = [
    columnHelper.accessor('name', {
      header: 'Project Name',
      cell: renderProjectNameCell,
    }),
    columnHelper.accessor('project_code', {
      header: 'Code',
      cell: renderMutedDashCell,
    }),
    columnHelper.accessor('customer_id', {
      header: 'Customer',
      cell: (info) => renderProjectCustomerCell(info, getCustomerNameById),
    }),
    columnHelper.accessor('billing_type', {
      header: 'Billing Type',
      cell: renderProjectBillingTypeCell,
    }),
    columnHelper.accessor('gst_applicable', {
      header: 'GST',
      cell: renderProjectGstCell,
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      cell: renderProjectStatusCell,
    }),
  ];

  if (userIsArAdmin) {
    columns.push(
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: (props) => renderProjectActionsCell(props, onEdit),
      })
    );
  }

  return columns;
};

const renderProjectsTable = (table) => (
  <div className="rounded-md border">
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id}>
                {header.isPlaceholder
                  ? null
                  : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
    <DataTablePagination table={table} />
  </div>
);

const renderEmptyProjectAction = ({
  handleCreate,
  hasProjectSearch,
  setProjectSearch,
  t,
  userIsArAdmin,
}) => {
  if (hasProjectSearch) {
    return (
      <Button variant="outline" onClick={() => setProjectSearch('')}>
        {t('projects.clearSearch')}
      </Button>
    );
  }

  if (!userIsArAdmin) return null;

  return <Button onClick={handleCreate}>{t('projects.addButton')}</Button>;
};

const renderProjectsBody = ({
  handleCreate,
  hasProjectSearch,
  isLoading,
  setProjectSearch,
  t,
  table,
  tableData,
  userIsArAdmin,
}) => {
  if (isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading projects...</p>
        </div>
      </div>
    );
  }

  if (tableData.length === 0) {
    return (
      <Empty className="border border-dashed border-border/70 bg-card/50">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Plus className="h-10 w-10 text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle>{t('projects.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {hasProjectSearch
              ? t('projects.empty.descriptionWithSearch')
              : t('projects.empty.description')}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {renderEmptyProjectAction({
            handleCreate,
            hasProjectSearch,
            setProjectSearch,
            t,
            userIsArAdmin,
          })}
        </EmptyContent>
      </Empty>
    );
  }

  return renderProjectsTable(table);
};

const validateGstPercentage = (value) => {
  const trimmedValue = toTrimmedString(value);
  if (!trimmedValue) return 'GST percentage is required';
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(trimmedValue)) {
    return 'Enter up to 2 digits and 2 decimals (e.g. 18.00)';
  }
  const parsedValue = parseDecimalInput(trimmedValue, MONEY_INPUT_OPTIONS);
  if (!Number.isFinite(parsedValue) || parsedValue <= 0 || parsedValue > 99.99) {
    return 'GST percentage must be between 0.01 and 99.99';
  }
  return null;
};

export default function Projects() {
  const { t } = useTranslation(['invoice-projects', 'invoice-common']);
  const dispatch = useDispatch();
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const {
    projects,
    allProjects,
    allProjectsLoading,
    allProjectsError,
    loading,
    error,
    pagination,
  } = useSelector((state) => state.project);
  const { allCustomers } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [selectedBillingType, setSelectedBillingType] = useState(
    PROJECT_DEFAULT_VALUES.billing_type
  );
  const [isGstApplicable, setIsGstApplicable] = useState(PROJECT_DEFAULT_VALUES.gst_applicable);
  const [isProjectCodeManuallyEdited, setIsProjectCodeManuallyEdited] = useState(false);
  const [projectCodeSuffix, setProjectCodeSuffix] = useState(() => createRandomCodeToken(4));
  const [projectSearch, setProjectSearch] = useState('');
  const [debouncedProjectSearch, setDebouncedProjectSearch] = useState('');
  const [localPagination, setLocalPagination] = useState({
    pageIndex: 0,
    pageSize: pagination.limit,
  });
  const [exportCsvLoading, setExportCsvLoading] = useState(false);
  const [exportExcelLoading, setExportExcelLoading] = useState(false);
  const {
    isDialogOpen,
    isEditMode,
    selectedItem: selectedProject,
    openCreate,
    openEdit,
    closeDialog,
    setIsDialogOpen,
  } = useCrudDialogState();

  const form = useForm({
    defaultValues: PROJECT_DEFAULT_VALUES,
  });

  useEffect(() => {
    dispatch(fetchAllCustomers());
    dispatch(fetchAllProjects());
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchProjects({
        page: pagination.page,
        limit: pagination.limit,
      })
    );
  }, [dispatch, pagination.page, pagination.limit]);

  useEffect(() => {
    setLocalPagination({
      pageIndex: 0,
      pageSize: pagination.limit,
    });
  }, [pagination.limit]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedProjectSearch(projectSearch.trim());
    }, 300);

    return () => clearTimeout(handler);
  }, [projectSearch]);

  const getCustomerNameById = (customerId) => {
    const customer = allCustomers.find((c) => c.id === customerId);
    return customer?.name || '';
  };

  const buildProjectCsvRow = (project) => {
    const customerName = project.customer?.name || getCustomerNameById(project.customer_id);
    const billingType =
      project.billing_type === 'time_and_material' ? 'Time & Material' : 'Fixed Price';
    const gstDisplay = project.gst_applicable ? `Yes (${project.gst_percentage || 0}%)` : 'No';

    return {
      ProjectName: project.name || '',
      Code: project.project_code || '',
      Customer: customerName,
      BillingType: billingType,
      GST: gstDisplay,
      CreditPeriodDays: project.credit_period_days || '',
      Status: normalizeProjectStatus(project),
    };
  };

  const handleExportProjectsCsv = async () => {
    setExportCsvLoading(true);

    try {
      const response = await invoiceApi.getProjects();
      const exportProjects = getExportProjects(response);

      if (exportProjects.length === 0) {
        toast.info('No projects found for export.');
        return;
      }

      const rows = exportProjects.map(buildProjectCsvRow);
      const csv = generateCsv(rows);
      downloadCsv(csv, 'projects.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export projects'));
    } finally {
      setExportCsvLoading(false);
    }
  };

  const handleExportProjectsExcel = async () => {
    setExportExcelLoading(true);

    try {
      const response = await invoiceApi.getProjects();
      const exportProjects = Array.isArray(response?.data)
        ? response.data
        : Array.isArray(response)
          ? response
          : [];

      if (exportProjects.length === 0) {
        toast.info('No projects found for export.');
        return;
      }

      const rows = exportProjects.map(buildProjectCsvRow);
      await downloadExcel(rows, 'projects.xlsx');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to export projects'));
    } finally {
      setExportExcelLoading(false);
    }
  };

  const hasProjectSearch = Boolean(debouncedProjectSearch);

  const filteredProjects = useMemo(() => {
    const source = getFilteredProjectSource({ allProjects, hasProjectSearch, projects });

    if (!hasProjectSearch) {
      return source;
    }

    const query = debouncedProjectSearch.toLowerCase();
    const startsWithMatches = [];
    const containsMatches = [];

    source.forEach((project) => {
      const name = project?.name?.toLowerCase();
      if (!name) return;

      if (name.startsWith(query)) {
        startsWithMatches.push(project);
      } else if (name.includes(query)) {
        containsMatches.push(project);
      }
    });

    return startsWithMatches.concat(containsMatches);
  }, [allProjects, projects, debouncedProjectSearch, hasProjectSearch]);

  useEffect(() => {
    if (hasProjectSearch) {
      setLocalPagination((prev) => ({
        ...prev,
        pageIndex: 0,
      }));
    }
  }, [hasProjectSearch, debouncedProjectSearch]);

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

  const handleCreate = () => {
    if (!userIsArAdmin) {
      toast.error(t('messages.unauthorized'));
      return;
    }

    openCreate();
    form.reset(PROJECT_DEFAULT_VALUES);
    setSelectedBillingType(PROJECT_DEFAULT_VALUES.billing_type);
    setIsGstApplicable(PROJECT_DEFAULT_VALUES.gst_applicable);
    setIsProjectCodeManuallyEdited(false);
    setProjectCodeSuffix(createRandomCodeToken(4));
  };

  const handleEdit = useCallback(
    (project) => {
      if (!userIsArAdmin) {
        toast.error(t('messages.unauthorized'));
        return;
      }
      const projectIsGstApplicable = Boolean(project.gst_applicable);
      openEdit(project);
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
    },
    [form, openEdit, userIsArAdmin, t]
  );

  const onSubmit = async (data) => {
    if (!userIsArAdmin) {
      toast.error(t('messages.unauthorized'));
      return;
    }

    try {
      const payload = buildProjectPayload(data);

      if (isEditMode) {
        await dispatch(updateProject({ id: selectedProject.id, data: payload })).unwrap();
        toast.success('Project updated successfully');
      } else {
        await dispatch(createProject(payload)).unwrap();
        toast.success('Project created successfully');
      }
      closeDialog();
      form.reset(PROJECT_DEFAULT_VALUES);
      setSelectedBillingType(PROJECT_DEFAULT_VALUES.billing_type);
      setIsGstApplicable(PROJECT_DEFAULT_VALUES.gst_applicable);
      setIsProjectCodeManuallyEdited(false);
      setProjectCodeSuffix(createRandomCodeToken(4));
    } catch (err) {
      // err may be a plain string, an Error object, or an API response object {error, restricted_fields}
      const apiMsg = err?.error || err?.message || (typeof err === 'string' ? err : null);
      toast.error(apiMsg || 'Failed to save project');
    }
  };

  const columns = createProjectColumns({
    getCustomerNameById,
    onEdit: handleEdit,
    userIsArAdmin,
  });

  const tableData = filteredProjects;
  const isClientPagination = hasProjectSearch;
  const tablePaginationState = isClientPagination
    ? localPagination
    : {
        pageIndex: pagination.page - 1,
        pageSize: pagination.limit,
      };
  const resolvedPageCount = isClientPagination
    ? Math.max(Math.ceil(tableData.length / Math.max(tablePaginationState.pageSize, 1)), 1)
    : pagination.totalPages;

  const table = useReactTable({
    data: tableData,
    columns,
    rowCount: isClientPagination ? tableData.length : pagination.total,
    state: {
      sorting,
      pagination: tablePaginationState,
    },
    pageCount: resolvedPageCount,
    manualPagination: !isClientPagination,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      if (isClientPagination) {
        setLocalPagination((prev) => (typeof updater === 'function' ? updater(prev) : updater));
        return;
      }

      const newPagination =
        typeof updater === 'function'
          ? updater({
              pageIndex: pagination.page - 1,
              pageSize: pagination.limit,
            })
          : updater;

      dispatch(
        setPagination({
          page: newPagination.pageIndex + 1,
          limit: newPagination.pageSize,
        })
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const isTableLoading = loading || (hasProjectSearch && allProjectsLoading);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('projects.title')}
        description={t('projects.subtitle')}
        actions={
          <>
            {userIsArAdmin && (
              <Button variant="outline" onClick={handleCreate}>
                <Plus className="mr-2 h-4 w-4" />
                {t('projects.addButton')}
              </Button>
            )}
            <Button variant="outline" onClick={handleExportProjectsCsv} disabled={exportCsvLoading}>
              {exportCsvLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Preparing CSV
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Export CSV
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={handleExportProjectsExcel}
              disabled={exportExcelLoading}
            >
              {exportExcelLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Preparing Excel
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Export Excel
                </>
              )}
            </Button>
          </>
        }
      />
      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="project-search"
          placeholder={t('projects.searchPlaceholder')}
          aria-label={t('projects.searchLabel')}
          value={projectSearch}
          onChange={(event) => setProjectSearch(event.target.value)}
          className="pl-9"
        />
      </div>

      {allProjectsError && hasProjectSearch && (
        <p className="text-sm text-destructive">{t('projects.errors.searchFailed')}</p>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          <p className="font-medium">{t('projects.errors.loadErrorText')}</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, t('projects.errors.loadFailed'))}
          </p>
        </div>
      )}

      {renderProjectsBody({
        handleCreate,
        hasProjectSearch,
        isLoading: isTableLoading,
        setProjectSearch,
        t,
        table,
        tableData,
        userIsArAdmin,
      })}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen && !userIsArAdmin) {
            toast.error(t('messages.unauthorized'));
            return;
          }
          setIsDialogOpen(nextOpen);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Project' : 'Create Project'}</DialogTitle>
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
                          options={allCustomers.map((customer) => ({
                            value: customer.id,
                            label: customer.name,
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
                    <FormItem className="flex flex-row items-center justify-between rounded-md border px-3 py-2 col-span-2">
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
                      validate: (value) => validateGstPercentage(value) ?? true,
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
                <Button type="submit">{isEditMode ? 'Update' : 'Create'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
