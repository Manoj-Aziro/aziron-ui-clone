import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  createColumnHelper,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';

import {
  clearCreditNotes,
  clearFilters,
  fetchCreditNotes,
  setFilters,
  setPagination,
} from '@/redux/slices/creditNoteSlice';
import { fetchInvoices, fetchInvoice } from '@/redux/slices/invoiceSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { fetchAllProjects } from '@/redux/slices/projectSlice';
import { isArAdmin } from '@/hooks/use-auth';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { normalizeEntityId } from './shared/invoiceIdentity';

import { Skeleton } from '@/components/ui/skeleton';
import { CreditNoteInvoicePickerDialog } from '@/components/invoice/CreditNoteInvoicePickerDialog';
import { CurrencyDisplay } from '@/components/invoice/CurrencyDisplay';
import { CreditNoteCreateDialog } from '@/components/invoice/CreditNoteCreateDialog';
import { CreditNotesEmptyState } from '@/components/invoice/CreditNotesEmptyState';
import { CreditNotesFilters } from '@/components/invoice/CreditNotesFilters';
import { CreditNotesHeaderActions } from '@/components/invoice/CreditNotesHeaderActions';
import { CreditNotesTable } from '@/components/invoice/CreditNotesTable';
import { DateDisplay } from '@/components/invoice/DateDisplay';
import { InvoicePageHeader } from '@/components/invoice/InvoicePageHeader';
import { InvoiceTableActions } from '@/components/invoice/InvoiceTableActions';
import { useFilterState } from '@/hooks/useFilterState';

const columnHelper = createColumnHelper();
const INITIAL_FILTERS = {
  customer_id: '',
  project_id: '',
  invoice_id: '',
  credit_type: '',
};
const INITIAL_API_FILTERS = { invoice_id: '', credit_type: '' };
const LOADING_KEYS = Array.from({ length: 5 }, (_, index) => `credit-note-loading-${index}`);

const getInvoiceId = (creditNote) =>
  normalizeEntityId(creditNote?.invoice?.id || creditNote?.invoice_id);

const getInvoiceNumber = (creditNote, invoices) => {
  if (creditNote?.invoice?.invoice_number) return creditNote.invoice.invoice_number;
  const invoice = invoices.find((entry) => String(entry.id) === String(creditNote?.invoice_id));
  return invoice?.invoice_number || creditNote?.invoice_id || '-';
};

const getInvoiceCustomerId = (invoice) => invoice?.customer_id || invoice?.customer?.id;

const getInvoiceProjectId = (invoice) => invoice?.project_id || invoice?.project?.id;

const getInvoiceForCreditNote = (creditNote, invoices) =>
  creditNote?.invoice ||
  invoices.find((invoice) => String(invoice.id) === String(creditNote?.invoice_id));

const renderStatus = (status) => {
  const normalizedStatus = String(status || 'draft').toLowerCase();
  const className =
    normalizedStatus === 'cancelled'
      ? 'bg-muted text-muted-foreground'
      : normalizedStatus === 'submitted'
        ? 'bg-blue-100 text-blue-800'
        : 'bg-amber-100 text-amber-800';
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>
      {status || 'draft'}
    </span>
  );
};

const renderLoading = () => (
  <div className="space-y-3">
    {LOADING_KEYS.map((key) => (
      <Skeleton key={key} className="h-12 w-full" />
    ))}
  </div>
);

export default function CreditNotes() {
  const { t } = useTranslation(['invoice-credit-notes', 'invoice-detail']);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { creditNotes, loading, error, pagination } = useSelector((state) => state.creditNote);
  const { invoices, currentInvoice } = useSelector((state) => state.invoice);
  const { allCustomers } = useSelector((state) => state.customer);
  const { allProjects } = useSelector((state) => state.project);
  const { user } = useSelector((state) => state.auth);
  const userIsArAdmin = isArAdmin(user);
  const [sorting, setSorting] = useState([]);
  const [showFilters, setShowFilters] = useState(true);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_API_FILTERS);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [editingCreditNote, setEditingCreditNote] = useState(null);
  const [invoicePickerOpen, setInvoicePickerOpen] = useState(false);
  const [creditNoteDialogOpen, setCreditNoteDialogOpen] = useState(false);
  const { filters: localFilters, setFilter, resetFilters } = useFilterState(INITIAL_FILTERS);

  useEffect(() => {
    dispatch(fetchInvoices({ limit: 1000 }));
    dispatch(fetchAllCustomers());
    dispatch(fetchAllProjects());
  }, [dispatch]);

  useEffect(() => {
    if (Array.isArray(appliedFilters.invoice_id) && appliedFilters.invoice_id.length === 0) {
      dispatch(clearCreditNotes());
      dispatch(setPagination({ total: 0, totalPages: 0 }));
      return;
    }

    dispatch(
      fetchCreditNotes({
        page: pagination.page,
        limit: pagination.limit,
        ...appliedFilters,
      })
    );
  }, [dispatch, pagination.page, pagination.limit, appliedFilters]);

  const projectOptions = useMemo(() => {
    const projectsForCustomer = localFilters.customer_id
      ? allProjects.filter(
          (project) => String(project.customer_id) === String(localFilters.customer_id)
        )
      : allProjects;

    return [
      { value: '', label: t('filters.allProjects') },
      ...projectsForCustomer.map((project) => ({
        value: project.id,
        label: project.name,
      })),
    ];
  }, [allProjects, localFilters.customer_id, t]);

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((invoice) => {
        const matchesCustomer =
          !localFilters.customer_id ||
          String(getInvoiceCustomerId(invoice)) === String(localFilters.customer_id);
        const matchesProject =
          !localFilters.project_id ||
          String(getInvoiceProjectId(invoice)) === String(localFilters.project_id);
        return matchesCustomer && matchesProject;
      }),
    [invoices, localFilters.customer_id, localFilters.project_id]
  );

  const invoiceOptions = useMemo(
    () =>
      filteredInvoices.map((invoice) => ({
        value: invoice.id,
        label: invoice.invoice_number || invoice.id,
        keywords: [invoice.customer?.name, invoice.customer_name].filter(Boolean),
      })),
    [filteredInvoices]
  );

  const invoiceIdsForRequest = useMemo(() => {
    if (localFilters.invoice_id) return localFilters.invoice_id;
    if (localFilters.customer_id || localFilters.project_id) {
      return filteredInvoices.map((invoice) => invoice.id);
    }
    return '';
  }, [
    filteredInvoices,
    localFilters.customer_id,
    localFilters.invoice_id,
    localFilters.project_id,
  ]);

  useEffect(() => {
    if (
      localFilters.project_id &&
      !allProjects.some(
        (project) =>
          String(project.id) === String(localFilters.project_id) &&
          (!localFilters.customer_id ||
            String(project.customer_id) === String(localFilters.customer_id))
      )
    ) {
      setFilter('project_id', '');
      return;
    }

    if (
      localFilters.invoice_id &&
      !filteredInvoices.some((invoice) => String(invoice.id) === String(localFilters.invoice_id))
    ) {
      setFilter('invoice_id', '');
    }
  }, [allProjects, filteredInvoices, localFilters, setFilter]);

  const handleApplyFilters = () => {
    setAppliedFilters({
      invoice_id: invoiceIdsForRequest,
      credit_type: localFilters.credit_type,
    });
    dispatch(setFilters(localFilters));
    dispatch(setPagination({ page: 1 }));
  };

  const handleClearFilters = () => {
    resetFilters();
    setAppliedFilters(INITIAL_API_FILTERS);
    dispatch(clearFilters());
    dispatch(setPagination({ page: 1 }));
  };

  const loadInvoice = useCallback(
    async (creditNote) => {
      const existingInvoice = getInvoiceForCreditNote(creditNote, invoices);
      if (existingInvoice?.total_amount != null || existingInvoice?.total_invoice_value != null) {
        return existingInvoice;
      }

      const invoiceId = getInvoiceId(creditNote);
      if (!invoiceId) return null;

      const response = await dispatch(fetchInvoice(invoiceId)).unwrap();
      return response?.data || currentInvoice;
    },
    [currentInvoice, dispatch, invoices]
  );

  const handleEdit = useCallback(
    async (creditNote) => {
      try {
        const invoice = await loadInvoice(creditNote);
        if (!invoice) {
          toast.error(t('errors.invoiceUnavailable'));
          return;
        }
        setSelectedInvoice(invoice);
        setEditingCreditNote(creditNote);
      } catch (requestError) {
        toast.error(getErrorMessage(requestError, t('errors.invoiceUnavailable')));
      }
    },
    [loadInvoice, t]
  );

  const handleCreate = async () => {
    if (!selectedInvoice) {
      setInvoicePickerOpen(true);
      return;
    }
    setEditingCreditNote(null);
    setCreditNoteDialogOpen(true);
  };

  const columns = useMemo(
    () => [
      columnHelper.accessor('credit_note_number', {
        header: t('columns.number'),
        cell: (info) => <span className="font-medium">{info.getValue() || '-'}</span>,
      }),
      columnHelper.accessor('credit_date', {
        header: t('columns.date'),
        cell: (info) => <DateDisplay date={info.getValue()} />,
      }),
      columnHelper.display({
        id: 'invoice_number',
        header: t('columns.invoice'),
        cell: (info) => {
          const creditNote = info.row.original;
          const invoiceId = getInvoiceId(creditNote);
          const invoiceNumber = getInvoiceNumber(creditNote, invoices);
          return invoiceId ? (
            <button
              type="button"
              className="font-medium text-az-primary hover:underline"
              onClick={() => navigate(`/invoices/${invoiceId}`)}
            >
              {invoiceNumber}
            </button>
          ) : (
            <span className="text-muted-foreground">{invoiceNumber}</span>
          );
        },
      }),
      columnHelper.accessor('amount', {
        header: t('columns.amount'),
        cell: (info) => (
          <CurrencyDisplay
            amount={info.getValue()}
            currency={info.row.original.invoice?.currency}
          />
        ),
      }),
      columnHelper.accessor('reason', {
        header: t('columns.reason'),
        cell: (info) => (
          <span className="block max-w-[260px] truncate" title={info.getValue() || ''}>
            {info.getValue() || '-'}
          </span>
        ),
      }),
      columnHelper.accessor('credit_type', {
        header: t('columns.type'),
        cell: (info) => <span className="capitalize">{info.getValue() || 'partial'}</span>,
      }),
      columnHelper.accessor('status', {
        header: t('columns.status'),
        cell: (info) => renderStatus(info.getValue()),
      }),
      columnHelper.display({
        id: 'actions',
        header: t('columns.actions'),
        cell: (info) => {
          const creditNote = info.row.original;
          return (
            <InvoiceTableActions
              invoice={creditNote}
              onView={() => {
                const invoiceId = getInvoiceId(creditNote);
                if (invoiceId) navigate(`/invoices/${invoiceId}`);
              }}
              onEdit={
                userIsArAdmin && creditNote.status !== 'cancelled'
                  ? () => handleEdit(creditNote)
                  : undefined
              }
            />
          );
        },
      }),
    ],
    [handleEdit, invoices, navigate, t, userIsArAdmin]
  );

  const table = useReactTable({
    data: creditNotes,
    columns,
    rowCount: pagination.total,
    state: { sorting, pagination: { pageIndex: pagination.page - 1, pageSize: pagination.limit } },
    pageCount: pagination.totalPages,
    manualPagination: true,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater({ pageIndex: pagination.page - 1, pageSize: pagination.limit })
          : updater;
      dispatch(setPagination({ page: next.pageIndex + 1, limit: next.pageSize }));
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const hasActiveFilters = Object.values(localFilters).some(Boolean);
  const dialogInvoice = selectedInvoice;
  const dialogOpen = creditNoteDialogOpen || editingCreditNote !== null;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <InvoicePageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <CreditNotesHeaderActions
            showFilters={showFilters}
            userIsArAdmin={userIsArAdmin}
            onToggleFilters={() => setShowFilters((visible) => !visible)}
            onCreate={handleCreate}
            t={t}
          />
        }
      />

      <CreditNotesFilters
        allCustomers={allCustomers}
        filters={localFilters}
        invoiceOptions={invoiceOptions}
        projectOptions={projectOptions}
        setFilter={setFilter}
        visible={showFilters}
        onApplyFilters={handleApplyFilters}
        onClearFilters={handleClearFilters}
        t={t}
      />

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          <p className="font-medium">{t('errors.loadingTitle')}</p>
          <p className="text-sm">{getErrorMessage(error, t('errors.loadingDescription'))}</p>
        </div>
      )}
      {loading ? (
        renderLoading()
      ) : creditNotes.length === 0 ? (
        <CreditNotesEmptyState
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearFilters}
          t={t}
        />
      ) : (
        <CreditNotesTable table={table} />
      )}

      <CreditNoteInvoicePickerDialog
        invoiceOptions={invoiceOptions}
        invoices={invoices}
        open={invoicePickerOpen}
        selectedInvoice={selectedInvoice}
        setSelectedInvoice={setSelectedInvoice}
        onContinue={() => {
          setInvoicePickerOpen(false);
          setCreditNoteDialogOpen(true);
        }}
        onOpenChange={setInvoicePickerOpen}
        t={t}
      />

      <CreditNoteCreateDialog
        invoice={dialogInvoice}
        currentOutstanding={dialogInvoice?.outstanding_amount ?? dialogInvoice?.total_amount}
        open={dialogOpen}
        onOpenChange={(open) => {
          setCreditNoteDialogOpen(open);
          if (!open) {
            setEditingCreditNote(null);
            setSelectedInvoice(null);
          }
        }}
        initialCreditNote={editingCreditNote}
        onSuccess={() => {
          setCreditNoteDialogOpen(false);
          setEditingCreditNote(null);
          setSelectedInvoice(null);
          if (Array.isArray(appliedFilters.invoice_id) && appliedFilters.invoice_id.length === 0) {
            dispatch(clearCreditNotes());
            dispatch(setPagination({ total: 0, totalPages: 0 }));
            return;
          }
          dispatch(
            fetchCreditNotes({ page: pagination.page, limit: pagination.limit, ...appliedFilters })
          );
        }}
      />
    </section>
  );
}
