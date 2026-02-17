import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Plus, Trash2, Edit } from 'lucide-react';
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
  fetchCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  setCurrentCustomer,
  clearCurrentCustomer,
  setPagination,
} from '@/redux/slices/customerSlice';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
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
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia } from '@/components/ui/empty';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DataTablePagination } from '@/components/ui/pagination';

const columnHelper = createColumnHelper();

export default function Customers() {
  const dispatch = useDispatch();
  const { customers, loading, error, pagination } = useSelector((state) => state.customer);
  const [sorting, setSorting] = useState([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState(null);

  const form = useForm({
    defaultValues: {
      name: '',
      email: '',
      country: '',
      credit_period_days: 30,
      is_active: true,
    },
  });

  useEffect(() => {
    dispatch(fetchCustomers({
      page: pagination.page,
      limit: pagination.limit,
    }));
  }, [dispatch, pagination.page, pagination.limit]);

  const handleCreate = () => {
    setIsEditMode(false);
    setSelectedCustomer(null);
    form.reset({
      name: '',
      email: '',
      country: '',
      credit_period_days: 30,
      is_active: true,
    });
    setIsDialogOpen(true);
  };

  const handleEdit = (customer) => {
    setIsEditMode(true);
    setSelectedCustomer(customer);
    form.reset({
      name: customer.name,
      email: customer.email,
      country: customer.country,
      credit_period_days: customer.credit_period_days,
      is_active: customer.is_active,
    });
    setIsDialogOpen(true);
  };

  const handleDeleteClick = (customer) => {
    setCustomerToDelete(customer);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    try {
      await dispatch(deleteCustomer(customerToDelete.id)).unwrap();
      toast.success('Customer deleted successfully');
      setDeleteDialogOpen(false);
      setCustomerToDelete(null);
    } catch (err) {
      toast.error(err?.message || 'Failed to delete customer');
    }
  };

  const onSubmit = async (data) => {
    try {
      if (isEditMode) {
        await dispatch(updateCustomer({ id: selectedCustomer.id, data })).unwrap();
        toast.success('Customer updated successfully');
      } else {
        await dispatch(createCustomer(data)).unwrap();
        toast.success('Customer created successfully');
      }
      setIsDialogOpen(false);
      form.reset();
    } catch (err) {
      toast.error(err?.message || 'Failed to save customer');
    }
  };

  const columns = [
    columnHelper.accessor('name', {
      header: 'Name',
      cell: (info) => <span className="font-medium">{info.getValue()}</span>,
    }),
    columnHelper.accessor('email', {
      header: 'Email',
      cell: (info) => <span className="text-muted-foreground">{info.getValue()}</span>,
    }),
    columnHelper.accessor('country', {
      header: 'Country',
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor('credit_period_days', {
      header: 'Credit Period (Days)',
      cell: (info) => <span className="text-center w-full block">{info.getValue()}</span>,
    }),
    columnHelper.accessor('is_active', {
      header: 'Active',
      cell: (info) => (
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
            info.getValue() ? 'bg-green-500 text-white' : 'bg-gray-500 text-white'
          }`}
        >
          {info.getValue() ? 'Active' : 'Inactive'}
        </span>
      ),
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: (props) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleEdit(props.row.original)}
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDeleteClick(props.row.original)}
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    }),
  ];

  const table = useReactTable({
    data: customers,
    columns,
    state: {
      sorting,
      pagination: {
        pageIndex: pagination.page - 1, // TanStack uses 0-indexed
        pageSize: pagination.limit,
      },
    },
    pageCount: pagination.totalPages,
    manualPagination: true, // Server-side pagination
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      const newPagination =
        typeof updater === 'function'
          ? updater({
              pageIndex: pagination.page - 1,
              pageSize: pagination.limit,
            })
          : updater;

      dispatch(
        setPagination({
          page: newPagination.pageIndex + 1, // Convert to 1-indexed
          limit: newPagination.pageSize,
        })
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Customers</h1>
          <p className="text-muted-foreground">
            Manage your customer database for invoicing
          </p>
        </div>
        <Button variant="outline" onClick={handleCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Add Customer
        </Button>
      </header>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
          <p className="font-medium">Error loading customers</p>
          <p className="text-sm text-destructive/80">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No customers yet</EmptyTitle>
            <EmptyDescription>
              Add your first customer to start creating invoices
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={handleCreate}>Add Customer</Button>
          </EmptyContent>
        </Empty>
      ) : (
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
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Customer' : 'Create Customer'}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                rules={{ required: 'Name is required', minLength: { value: 2, message: 'Name must be at least 2 characters' } }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Customer name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                rules={{ required: 'Email is required', pattern: { value: /^\S+@\S+$/i, message: 'Invalid email' } }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email *</FormLabel>
                    <FormControl>
                      <Input {...field} type="email" placeholder="customer@example.com" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="country"
                rules={{ required: 'Country is required' }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Country *</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Country" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="credit_period_days"
                rules={{ required: 'Credit period is required', min: { value: 1, message: 'Must be at least 1 day' } }}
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

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
        title="Delete Customer"
        description={`Are you sure you want to delete "${customerToDelete?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        variant="destructive"
      />
    </section>
  );
}
