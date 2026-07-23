import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronsUpDown, Edit } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { isFinanceUser, useAuthUser } from '@/hooks/use-auth';
import { fetchCustomer, updateCustomer } from '@/redux/slices/customerSlice';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BILLING_BOOK_OPTIONS, INVOICE_CURRENCY_OPTIONS, TEAM_CATEGORY_OPTIONS } from '@/constants';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { toIsoDateStart, toInputDate, toTrimmedString } from './shared/formValueTransforms';

const hasDisplayValue = (value) => value !== null && value !== undefined && value !== '';

const CUSTOMER_CURRENCY_OPTIONS = INVOICE_CURRENCY_OPTIONS.map((currency) => ({
  value: currency.value,
  label: currency.shortLabel,
}));
const CUSTOMER_DEFAULT_DIVISION = 'Aziro India';
const CUSTOMER_DEFAULT_BILLING_BOOK =
  BILLING_BOOK_OPTIONS.find((option) => option.value === CUSTOMER_DEFAULT_DIVISION)?.value ||
  BILLING_BOOK_OPTIONS[0].value;

const CUSTOMER_DEFAULT_VALUES = {
  name: '',
  billing_book: CUSTOMER_DEFAULT_BILLING_BOOK,
  currencies: [],
  team_category: 'Digital',
  status: 'active',
  msa_start_date: '',
  msa_end_date: '',
  primary_contact_name: '',
  primary_contact_email: '',
  primary_contact_phone: '',
  email: '',
  country: '',
  address: '',
  city: '',
  state: '',
  postal_code: '',
  website: '',
  notes: '',
};

const normalizeCurrencyValues = (value) => {
  if (Array.isArray(value)) {
    return value.map((entry) => toTrimmedString(entry)).filter(Boolean);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];

    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((entry) => toTrimmedString(entry))
        .filter(Boolean);
    }

    return [trimmed];
  }

  return [];
};

const sanitizeCurrencies = (value) => {
  const allowedCurrencyCodes = new Set(CUSTOMER_CURRENCY_OPTIONS.map((currency) => currency.value));
  const normalized = normalizeCurrencyValues(value).filter((currencyCode) =>
    allowedCurrencyCodes.has(currencyCode)
  );

  return Array.from(new Set(normalized));
};

const getCustomerCurrencies = (customer) =>
  sanitizeCurrencies(
    customer?.supported_currencies ?? customer?.currencies ?? customer?.currency ?? ''
  );

const buildCustomerPayload = (formData, { division } = {}) => {
  const payload = {
    name: toTrimmedString(formData.name),
    billing_book: formData.billing_book,
    division: toTrimmedString(division) || CUSTOMER_DEFAULT_DIVISION,
    team_category: formData.team_category,
    status: formData.status || 'active',
  };

  const selectedCurrencies = sanitizeCurrencies(formData.currencies);
  payload.supported_currencies = selectedCurrencies;

  const msaStartDate = toIsoDateStart(formData.msa_start_date);
  const msaEndDate = toIsoDateStart(formData.msa_end_date);
  if (msaStartDate) payload.msa_start_date = msaStartDate;
  if (msaEndDate) payload.msa_end_date = msaEndDate;

  [
    'primary_contact_name',
    'primary_contact_email',
    'primary_contact_phone',
    'email',
    'country',
    'city',
    'state',
    'postal_code',
    'website',
    'notes',
  ].forEach((field) => {
    const value = toTrimmedString(formData[field]);
    if (value) {
      payload[field] = value;
    }
  });

  const addressValue = toTrimmedString(formData.address);
  if (addressValue) {
    payload.billing_address = addressValue;
  }

  return payload;
};

const DetailField = ({ label, value }) => (
  <div>
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="font-medium">{hasDisplayValue(value) ? value : '-'}</p>
  </div>
);

DetailField.propTypes = {
  label: PropTypes.node.isRequired,
  value: PropTypes.node,
};

export default function InvoiceCustomerDetail() {
  const { t } = useTranslation('common');
  const { customerId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const authUser = useAuthUser();
  const userCanManageCustomers = isFinanceUser(authUser);
  const { currentCustomer } = useSelector((state) => state.customer);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [currencyPopoverOpen, setCurrencyPopoverOpen] = useState(false);

  const form = useForm({
    defaultValues: CUSTOMER_DEFAULT_VALUES,
  });

  useEffect(() => {
    const id = String(customerId ?? '').trim();
    if (!id) {
      navigate('/invoice-customers', { replace: true });
      return;
    }

    let cancelled = false;

    const loadCustomer = async () => {
      try {
        setIsLoading(true);
        setLoadError(null);
        await dispatch(fetchCustomer(id)).unwrap();
      } catch (error) {
        if (!cancelled) {
          setLoadError(getErrorMessage(error, 'Failed to load customer details'));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadCustomer();

    return () => {
      cancelled = true;
    };
  }, [customerId, dispatch, navigate]);

  if (isLoading) {
    return (
      <section className="space-y-4 px-4 py-6 lg:px-8">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="space-y-4 px-4 py-6 lg:px-8">
        <Button variant="ghost" onClick={() => navigate('/invoice-customers')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Customers
        </Button>
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">
          {loadError}
        </div>
      </section>
    );
  }

  const customer = currentCustomer;

  const openEditDialog = () => {
    if (!customer?.id) {
      return;
    }

    form.reset({
      name: customer.name || '',
      billing_book: customer.billing_book || CUSTOMER_DEFAULT_BILLING_BOOK,
      currencies: getCustomerCurrencies(customer),
      team_category: customer.team_category || 'Digital',
      status: customer.status || 'active',
      msa_start_date: toInputDate(customer.msa_start_date),
      msa_end_date: toInputDate(customer.msa_end_date),
      primary_contact_name: customer.primary_contact_name || '',
      primary_contact_email: customer.primary_contact_email || '',
      primary_contact_phone: customer.primary_contact_phone || '',
      email: customer.email || '',
      country: customer.country || '',
      address: customer.address || customer.billing_address || '',
      city: customer.city || '',
      state: customer.state || '',
      postal_code: customer.postal_code || '',
      website: customer.website || '',
      notes: customer.notes || '',
    });
    setCurrencyPopoverOpen(false);
    setIsDialogOpen(true);
  };

  const onSubmit = async (data) => {
    if (!userCanManageCustomers) {
      toast.error(t('messages.unauthorized'));
      return;
    }
    if (!customer?.id) {
      toast.error('Customer details are not available yet');
      return;
    }

    try {
      const payload = buildCustomerPayload(data, {
        division: customer?.division || CUSTOMER_DEFAULT_DIVISION,
      });
      await dispatch(updateCustomer({ id: customer.id, data: payload })).unwrap();
      await dispatch(fetchCustomer(String(customer.id))).unwrap();
      toast.success('Customer updated successfully');
      setIsDialogOpen(false);
      setCurrencyPopoverOpen(false);
    } catch (error) {
      toast.error(error?.message || 'Failed to save customer');
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <Button variant="ghost" onClick={() => navigate('/invoice-customers')}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Customers
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {customer?.name || 'Customer Details'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {userCanManageCustomers
              ? 'Customer details and billing profile.'
              : 'Read-only customer details.'}
          </p>
        </div>
        {userCanManageCustomers && customer?.id ? (
          <Button variant="outline" onClick={openEditDialog}>
            <Edit className="mr-2 h-4 w-4" />
            Edit Customer
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-lg border p-4 md:grid-cols-2">
        <DetailField label="Name" value={customer?.name} />
        <DetailField label="Billing Book" value={customer?.billing_book} />
        <DetailField label="Division" value={customer?.division} />
        <DetailField label="Team Category" value={customer?.team_category} />
        <DetailField label="Currencies" value={customer?.supported_currencies?.join?.(', ')} />
        <DetailField label="Status" value={customer?.status} />
        <DetailField label="MSA Start Date" value={customer?.msa_start_date} />
        <DetailField label="MSA End Date" value={customer?.msa_end_date} />
        <DetailField label="Primary Contact Name" value={customer?.primary_contact_name} />
        <DetailField label="Primary Contact Email" value={customer?.primary_contact_email} />
        <DetailField label="Primary Contact Phone" value={customer?.primary_contact_phone} />
        <DetailField label="Company Email" value={customer?.email} />
        <DetailField label="Country" value={customer?.country} />
        <DetailField label="Website" value={customer?.website} />
        <div className="md:col-span-2">
          <DetailField label="Address" value={customer?.address || customer?.billing_address} />
        </div>
        <DetailField label="City" value={customer?.city} />
        <DetailField label="State" value={customer?.state} />
        <DetailField label="Postal Code" value={customer?.postal_code} />
        <div className="md:col-span-2">
          <DetailField label="Notes" value={customer?.notes} />
        </div>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          className="max-h-[90vh] max-w-3xl overflow-y-auto"
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Edit Customer</DialogTitle>
            <DialogDescription>
              Add or update customer details used for invoicing and billing.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="name"
                  rules={{
                    required: 'Name is required',
                    minLength: { value: 2, message: 'Name must be at least 2 characters' },
                  }}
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
                          {BILLING_BOOK_OPTIONS.map((billingBook) => (
                            <SelectItem key={billingBook.value} value={billingBook.value}>
                              {billingBook.label}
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
                  name="currencies"
                  render={({ field }) => {
                    const selectedCurrencies = sanitizeCurrencies(field.value);
                    const selectedLabel =
                      selectedCurrencies.length > 0
                        ? selectedCurrencies.join(', ')
                        : 'Select currencies';

                    const toggleCurrency = (currencyCode) => {
                      const nextValues = selectedCurrencies.includes(currencyCode)
                        ? selectedCurrencies.filter((code) => code !== currencyCode)
                        : [...selectedCurrencies, currencyCode];
                      field.onChange(nextValues);
                    };

                    return (
                      <FormItem>
                        <FormLabel>Currencies</FormLabel>
                        <Popover open={currencyPopoverOpen} onOpenChange={setCurrencyPopoverOpen}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <button
                                type="button"
                                aria-expanded={currencyPopoverOpen}
                                className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              >
                                <span className="truncate text-left text-muted-foreground">
                                  {selectedLabel}
                                </span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent
                            align="start"
                            className="w-[var(--radix-popover-trigger-width)] p-2"
                          >
                            <div className="space-y-2">
                              {CUSTOMER_CURRENCY_OPTIONS.map((currency) => (
                                <label
                                  key={currency.value}
                                  className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted"
                                >
                                  <Checkbox
                                    checked={selectedCurrencies.includes(currency.value)}
                                    onCheckedChange={() => toggleCurrency(currency.value)}
                                  />
                                  <span className="text-sm">{currency.label}</span>
                                </label>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />

                <FormField
                  control={form.control}
                  name="team_category"
                  rules={{ required: 'Team category is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Team Category *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select team category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {TEAM_CATEGORY_OPTIONS.map((teamCategory) => (
                            <SelectItem key={teamCategory.value} value={teamCategory.value}>
                              {teamCategory.label}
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
                  name="status"
                  rules={{ required: 'Status is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status *</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="capitalize">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="msa_start_date"
                  rules={{ required: 'MSA start date is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>MSA Start Date *</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="msa_end_date"
                  rules={{ required: 'MSA end date is required' }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>MSA End Date *</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="primary_contact_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Primary Contact Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Primary contact person" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="primary_contact_email"
                  rules={{ pattern: { value: /^\S+@\S+$/i, message: 'Invalid email' } }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Primary Contact Email</FormLabel>
                      <FormControl>
                        <Input {...field} type="email" placeholder="contact@company.com" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="primary_contact_phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Primary Contact Phone</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="+1-555-0123" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  rules={{ pattern: { value: /^\S+@\S+$/i, message: 'Invalid email' } }}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company Email</FormLabel>
                      <FormControl>
                        <Input {...field} type="email" placeholder="info@company.com" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="country"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Country</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Country" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="website"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Website</FormLabel>
                      <FormControl>
                        <Input {...field} type="url" placeholder="https://example.com" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Address</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Street address" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="city"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>City</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="City" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>State</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="State" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="postal_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Postal Code</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Postal code" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea {...field} rows={3} placeholder="Additional customer notes" />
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

      {customer?.id ? (
        <p className="text-sm text-muted-foreground">
          View related projects from{' '}
          <Link className="text-primary hover:underline" to="/invoice-projects">
            Projects
          </Link>
          .
        </p>
      ) : null}
    </section>
  );
}
