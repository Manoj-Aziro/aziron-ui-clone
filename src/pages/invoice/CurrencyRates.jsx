import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Plus, Edit } from 'lucide-react';
import { useForm } from 'react-hook-form';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';
import { CURRENCY_RATE_OPTIONS } from '@/constants';

import {
  fetchCurrencyRates,
  createCurrencyRate,
  updateCurrencyRate,
} from '@/redux/slices/currencySlice';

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
import { MonthSelect } from '@/components/invoice/MonthSelect';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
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
import { getErrorMessage } from '@/lib/getErrorMessage';

const columnHelper = createColumnHelper();

const toMonthInputValue = (monthValue) => {
  if (!monthValue) return '';
  if (/^\d{4}-\d{2}$/.test(monthValue)) return monthValue;

  const parsed = new Date(monthValue);
  if (Number.isNaN(parsed.getTime())) return '';

  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

const toMonthPayloadValue = (monthValue) => {
  if (!monthValue) return '';
  return `${monthValue}-01T00:00:00Z`;
};

export default function CurrencyRates() {
  const dispatch = useDispatch();
  const { rates, loading, error } = useSelector((state) => state.currency);
  const [sorting, setSorting] = useState([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedRate, setSelectedRate] = useState(null);

  const form = useForm({
    defaultValues: {
      month: '',
      currency_code: 'INR',
      conversion_rate: '',
      division: 'Aziro India',
      billing_book: 'India Billing',
    },
  });

  useEffect(() => {
    dispatch(fetchCurrencyRates());
  }, [dispatch]);

  const handleCreate = () => {
    setIsEditMode(false);
    setSelectedRate(null);
    form.reset({
      month: '',
      currency_code: 'INR',
      conversion_rate: '',
      division: 'Aziro India',
      billing_book: 'India Billing',
    });
    setIsDialogOpen(true);
  };

  const handleEdit = (rate) => {
    setIsEditMode(true);
    setSelectedRate(rate);
    form.reset({
      month: toMonthInputValue(rate.month),
      currency_code: rate.currency_code || rate.currency || 'INR',
      conversion_rate: String(rate.conversion_rate ?? rate.rate ?? ''),
      division: rate.division || 'Aziro India',
      billing_book: rate.billing_book || 'India Billing',
    });
    setIsDialogOpen(true);
  };

  const onSubmit = async (data) => {
    try {
      const payload = {
        month: toMonthPayloadValue(data.month),
        currency_code: data.currency_code,
        conversion_rate: parseFloat(data.conversion_rate),
        division: data.division.trim(),
        billing_book: data.billing_book.trim(),
      };

      if (isEditMode) {
        await dispatch(updateCurrencyRate({ id: selectedRate.id, data: payload })).unwrap();
        toast.success('Currency rate updated successfully');
      } else {
        await dispatch(createCurrencyRate(payload)).unwrap();
        toast.success('Currency rate created successfully');
      }
      setIsDialogOpen(false);
      form.reset();
    } catch (err) {
      toast.error(err?.message || 'Failed to save currency rate');
    }
  };

  const formatMonth = (month) => {
    if (!month) return 'Unknown';
    const normalized = toMonthInputValue(month);
    if (!normalized) return 'Unknown';
    const [year, monthNum] = normalized.split('-');
    const date = new Date(Number(year), Number(monthNum) - 1);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  };

  const columns = [
    columnHelper.accessor('month', {
      header: 'Month',
      cell: (info) => <span className="font-medium">{formatMonth(info.getValue())}</span>,
    }),
    columnHelper.accessor((row) => row.currency_code || row.currency || '-', {
      id: 'currency_code',
      header: 'Currency',
      cell: (info) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-blue-500 text-white">
          {info.getValue()}
        </span>
      ),
    }),
    columnHelper.accessor((row) => row.conversion_rate ?? row.rate ?? 0, {
      id: 'conversion_rate',
      header: 'Exchange Rate',
      cell: (info) => (
        <span className="font-medium">₹{parseFloat(info.getValue()).toFixed(4)}</span>
      ),
    }),
    columnHelper.accessor('updated_by', {
      header: 'Updated By',
      cell: (info) => <span className="text-muted-foreground">{info.getValue() || 'System'}</span>,
    }),
    columnHelper.accessor('updated_at', {
      header: 'Last Updated',
      cell: (info) => (
        <span className="text-muted-foreground">
          {info.getValue()
            ? new Date(info.getValue()).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })
            : '-'}
        </span>
      ),
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Actions',
      cell: (props) => (
        <Button variant="ghost" size="sm" onClick={() => handleEdit(props.row.original)}>
          <Edit className="h-4 w-4" />
        </Button>
      ),
    }),
  ];

  const table = useReactTable({
    data: rates,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Currency Rates</h1>
          <p className="text-muted-foreground">
            Manage monthly currency exchange rates for accurate invoice conversions
          </p>
        </div>
        <Button variant="outline" onClick={handleCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Add Rate
        </Button>
      </header>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 text-destructive p-4">
          <p className="font-medium">Error loading currency rates</p>
          <p className="text-sm text-destructive/80">
            {getErrorMessage(error, 'Failed to load currency rates')}
          </p>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : rates.length === 0 ? (
        <Empty className="border border-dashed border-border/70 bg-card/50">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Plus className="h-10 w-10 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle>No currency rates yet</EmptyTitle>
            <EmptyDescription>
              Add currency rates for accurate USD to INR conversions in invoices
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={handleCreate}>Add Rate</Button>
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
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Currency Rate' : 'Add Currency Rate'}</DialogTitle>
            <DialogDescription>
              Configure the monthly conversion rate used for invoice calculations.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="month"
                rules={{ required: 'Month is required' }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Month *</FormLabel>
                    <FormControl>
                      <MonthSelect value={field.value} onChange={field.onChange} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="currency_code"
                rules={{ required: 'Currency is required' }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Currency *</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select currency" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CURRENCY_RATE_OPTIONS.map((currency) => (
                          <SelectItem key={currency.value} value={currency.value}>
                            {currency.longLabel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="conversion_rate"
                rules={{
                  required: 'Exchange rate is required',
                  validate: (value) => {
                    const num = parseFloat(value);
                    if (isNaN(num) || num <= 0) {
                      return 'Rate must be a positive number';
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conversion Rate *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="0.0001"
                        min="0"
                        placeholder="e.g., 83.5000"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="division"
                rules={{ required: 'Division is required' }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Division *</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select division" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Aziro India">Aziro India</SelectItem>
                        <SelectItem value="Aziro India - Export">Aziro India - Export</SelectItem>
                        <SelectItem value="Aziro US">Aziro US</SelectItem>
                        <SelectItem value="Gophers India">Gophers India</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="billing_book"
                rules={{ required: 'Billing book is required' }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Billing Book *</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select billing book" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Aziro India">Aziro India</SelectItem>
                        <SelectItem value="Aziro India - Export">Aziro India - Export</SelectItem>
                        <SelectItem value="India Billing">India Billing</SelectItem>
                        <SelectItem value="US Billing">US Billing</SelectItem>
                      </SelectContent>
                    </Select>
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
    </section>
  );
}
