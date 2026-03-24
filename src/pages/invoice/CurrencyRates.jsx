import { useState, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Plus, Edit } from 'lucide-react';
import { useAuthUser, isArAdmin } from '@/hooks/use-auth';
import { useForm } from 'react-hook-form';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { toast } from 'sonner';
import { CURRENCY_RATE_OPTIONS, CURRENCY_CONFIG } from '@/constants';
import { parseDecimalInput, parseDecimalInputOrZero } from '@/lib/decimalInput';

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
import CsvExportButton from '@/components/ui/CSVExportButton';

const columnHelper = createColumnHelper();
const RATE_INPUT_OPTIONS = { maxFractionDigits: 4 };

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

const parseMonthParts = (value) => {
  if (!value) {
    return { year: '', month: '' };
  }

  const match = value.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!match) {
    return { year: '', month: '' };
  }

  return { year: match[1], month: match[2] };
};

export default function CurrencyRates() {
  const { t } = useTranslation(['invoices']);
  const dispatch = useDispatch();
  const { rates, loading, error } = useSelector((state) => state.currency);
  const authUser = useAuthUser();
  const userIsArAdmin = isArAdmin(authUser);
  const [sorting, setSorting] = useState([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedRate, setSelectedRate] = useState(null);
  const [monthSelection, setMonthSelection] = useState({ month: '', year: '' });

  const form = useForm({
    defaultValues: {
      month: '',
      currency_code: 'INR',
      conversion_rate: '',
    },
  });

  useEffect(() => {
    dispatch(fetchCurrencyRates());
  }, [dispatch]);

  const formatMonth = (month) => {
    if (!month) return 'Unknown';
    const normalized = toMonthInputValue(month);
    if (!normalized) return 'Unknown';
    const [year, monthNum] = normalized.split('-');
    const date = new Date(Number(year), Number(monthNum) - 1);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  };

  const csvData = useMemo(() => {
    return (rates || []).map((rate) => ({
      Month: formatMonth(rate.month),
      Currency: rate.currency_code || rate.currency || '-',
      'Exchange Rate (per 1 USD)': parseDecimalInputOrZero(
        rate.conversion_rate ?? rate.rate ?? 0,
        RATE_INPUT_OPTIONS
      ).toFixed(2),
      'Created At': rate.created_at
        ? new Date(rate.created_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '-',
      'Last Updated': rate.updated_at
        ? new Date(rate.updated_at).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : '-',
      'Updated By': rate.updated_by || 'System',
    }));
  }, [rates]);

  const showManageRatesUnauthorizedMessage = () => {
    toast.error('Only AR Admin users can manage currency rates');
  };

  const handleCreate = () => {
    if (!userIsArAdmin) {
      showManageRatesUnauthorizedMessage();
      return;
    }

    setIsEditMode(false);
    setSelectedRate(null);
    form.reset({
      month: '',
      currency_code: 'INR',
      conversion_rate: '',
    });
    setMonthSelection({ month: '', year: '' });
    setIsDialogOpen(true);
  };

  const handleEdit = (rate) => {
    if (!userIsArAdmin) {
      showManageRatesUnauthorizedMessage();
      return;
    }

    setIsEditMode(true);
    setSelectedRate(rate);
    form.reset({
      month: toMonthInputValue(rate.month),
      currency_code: rate.currency_code || rate.currency || 'INR',
      conversion_rate: String(rate.conversion_rate ?? rate.rate ?? ''),
    });
    setMonthSelection(parseMonthParts(toMonthInputValue(rate.month)));
    setIsDialogOpen(true);
  };

  const onSubmit = async (data) => {
    if (!userIsArAdmin) {
      showManageRatesUnauthorizedMessage();
      return;
    }

    try {
      const payload = {
        month: toMonthPayloadValue(data.month),
        currency_code: data.currency_code,
        conversion_rate: parseDecimalInput(data.conversion_rate, RATE_INPUT_OPTIONS),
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
      setMonthSelection({ month: '', year: '' });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save currency rate'));
    }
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
      header: 'Exchange Rate (per 1 USD)',
      cell: (info) => {
        const currency = info.row.original.currency_code || info.row.original.currency || '';
        const symbol = CURRENCY_CONFIG[currency]?.symbol || currency;
        const rate = parseDecimalInputOrZero(info.getValue(), RATE_INPUT_OPTIONS).toFixed(2);
        return (
          <span className="font-medium">
            {symbol} {rate}
          </span>
        );
      },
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
    ...(userIsArAdmin
      ? [
          columnHelper.display({
            id: 'actions',
            header: 'Actions',
            cell: (props) => (
              <Button variant="ghost" size="sm" onClick={() => handleEdit(props.row.original)}>
                <Edit className="h-4 w-4" />
              </Button>
            ),
          }),
        ]
      : []),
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
        <div className="flex gap-2 items-center">
          {userIsArAdmin && (
            <Button variant="outline" onClick={handleCreate}>
              <Plus className="h-4 w-4 mr-2" />
              Add Rate
            </Button>
          )}
          <CsvExportButton data={csvData} filename="currency_rates.csv" />
        </div>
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
            {userIsArAdmin ? (
              <Button onClick={handleCreate}>Add Rate</Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                You have read-only access to currency rates.
              </p>
            )}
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
      <Dialog
        open={isDialogOpen}
        onOpenChange={(nextOpen) => {
          if (nextOpen && !userIsArAdmin) {
            showManageRatesUnauthorizedMessage();
            return;
          }
          setIsDialogOpen(nextOpen);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEditMode ? 'Edit Currency Rate' : 'Add Currency Rate'}</DialogTitle>
            <DialogDescription>
              Configure the monthly conversion rate used for invoice calculations. All rates
              represent how many units of the selected currency equal{' '}
              <span className="font-medium text-foreground">1 USD</span>.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="month"
                rules={{
                  validate: () => {
                    if (!monthSelection.month && !monthSelection.year) {
                      return 'Month is required';
                    }
                    if (monthSelection.month && !monthSelection.year) {
                      return 'Year is required';
                    }
                    if (!monthSelection.month && monthSelection.year) {
                      return 'Month is required';
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Month and Year *</FormLabel>
                    <FormControl>
                      <MonthSelect
                        value={field.value}
                        onChange={field.onChange}
                        onSelectionChange={setMonthSelection}
                      />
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
                    {field.value && (
                      <p className="text-sm text-muted-foreground">
                        Conversion direction:{' '}
                        <span className="font-medium text-foreground">
                          1 USD = {form.watch('conversion_rate') || '...'} {field.value}
                        </span>
                      </p>
                    )}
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
                    const num = parseDecimalInput(value, RATE_INPUT_OPTIONS);
                    if (Number.isNaN(num) || num <= 0) {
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
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g., 83.5000"
                      />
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
    </section>
  );
}
