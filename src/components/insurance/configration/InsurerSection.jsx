import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker } from '@/components/invoice/DatePicker';
import { InsurerStatusChips } from './InsurerStatusChips';
import { SectionCard } from './SectionCard';
import InsurerSectionActions from './InsurerSectionActions';
import Text from '@/components/ui/text';
import apiClient from '@/lib/apiClient';
import { CONFIG_ENDPOINTS } from '../common/api-contsants';

const INSURER_QUERY_KEY = ['insurer-details'];

const SKELETON_CSS = 'h-9 w-full rounded-xl bg-secondary';

function parseDate(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return isNaN(d.getTime()) ? undefined : d;
}

function formatDate(date) {
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDateString(value) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const POLICY_TYPE_OPTIONS = [
  { value: 'group', label: 'Group Mediclaim' },
  { value: 'individual', label: 'Individual' },
  { value: 'family_floater', label: 'Family Floater' },
  { value: 'top_up', label: 'Top-up / Super Top-up' },
];

const FIELD_CLASSNAME =
  'rounded-xl border-border bg-background text-sm shadow-none focus-visible:ring-2 focus-visible:ring-primary/30';

const { ACTIVE_POLICY } = CONFIG_ENDPOINTS;

async function fetchInsurerDetailsSec() {
  const { data } = await apiClient.get(ACTIVE_POLICY);

  const { policies } = data || {};

  const [activePolicy] = policies.filter((policy) => policy.is_active);

  return activePolicy;
}

export function InsurerSection() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: INSURER_QUERY_KEY,
    queryFn: () => {
      return fetchInsurerDetailsSec();
      // return fetchInsurerDetails();
    },
  });

  const form = useForm({
    mode: 'onChange',
  });

  useEffect(() => {
    if (data) {
      form.reset({
        ...data,
        effective_date: normalizeDateString(data.effective_date),
        expiry_date: normalizeDateString(data.expiry_date),
      });
    }
  }, [data, form]);

  const mutation = useMutation({
    mutationFn: async (payload) => {
      const { policyId, ...body } = payload;
      const { data: responseData } = await apiClient.put(`${ACTIVE_POLICY}/${policyId}`, body);
      return responseData;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INSURER_QUERY_KEY });
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const handleSave = (values) => {
    if (!data?.id) return;

    const payload = {
      policyId: data.id,
      name: values.name,
      policy_number: values.policy_number,
      contact_person: values.contact_person,
      contact_email: values.contact_email,
      expiry_date: normalizeDateString(values.expiry_date),
      is_active: data.is_active,
    };

    mutation.mutate(payload);
  };

  const handleCancelEdit = () => {
    if (data) {
      form.reset(data);
    }
    setEditing(false);
  };

  const handleStartEdit = () => {
    if (data) {
      form.reset(data);
    }
    setEditing(true);
    setSaved(false);
  };

  const showActions = !isLoading && !isError;

  return (
    <SectionCard
      id="section-insurer"
      icon={Building2}
      title="Health Insurer Details"
      subtitle="Provide details of your health insurance provider and policy"
      action={
        showActions ? (
          <InsurerSectionActions
            editing={editing}
            saved={saved}
            isSaving={mutation.isPending}
            onStartEdit={handleStartEdit}
            onCancelEdit={handleCancelEdit}
            onSave={form.handleSubmit(handleSave)}
          />
        ) : null
      }
    >
      {isError && (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <p className="text-sm text-destructive">
            {error?.message || 'Failed to load insurer details.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {!isError && (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
            <fieldset className="grid md:grid-cols-2 gap-4">
              <section className="md:col-span-2">
                <legend className="text-[12px] font-bold">Policy details</legend>
                <Text variant="xxs">Insurer identity and coverage period</Text>
              </section>

              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[12px]">
                      Insurer Name <span className="text-destructive">*</span>
                    </FormLabel>

                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          disabled={!editing}
                          placeholder="e.g. Star Health Insurance"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="policy_number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Policy Number *</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          disabled={!editing}
                          placeholder="e.g. P/161123/01/2026/..."
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="effective_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Policy Effective Date *</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <DatePicker
                          value={parseDate(field.value)}
                          onChange={(date) => field.onChange(formatDate(date))}
                          placeholder="Select effective date"
                          disabled={!editing ? true : () => false}
                          className={`w-full h-9 px-3 py-0 text-sm md:text-sm hover:bg-background hover:text-foreground ${FIELD_CLASSNAME}`}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expiry_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Policy Expiry Date *</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <DatePicker
                          value={parseDate(field.value)}
                          onChange={(date) => field.onChange(formatDate(date))}
                          placeholder="Select expiry date"
                          disabled={!editing ? true : () => false}
                          className={`w-full h-9 px-3 py-0 text-sm md:text-sm hover:bg-background hover:text-foreground ${FIELD_CLASSNAME}`}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />
            </fieldset>

            {data && !editing && <InsurerStatusChips data={data} />}

            <fieldset className="grid md:grid-cols-3 gap-4">
              <section className="md:col-span-3">
                <legend>Insurer contact</legend>
                <p>Primary contact at the insurance provider</p>
              </section>

              <FormField
                control={form.control}
                name="contact_person"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Insurer contact name</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          disabled={!editing}
                          placeholder="e.g. Ramesh Subramaniam"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="contact_email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Insurer contact Email</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          type="email"
                          disabled={!editing}
                          placeholder="rm@insurer.com"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="contact_phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Insurer Contact Phone</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          disabled={!editing}
                          placeholder="+91 XXXXX XXXXX"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />
            </fieldset>

            <fieldset className="grid md:grid-cols-3 gap-4">
              <section className="md:col-span-3">
                <legend>HR contact</legend>
                <p>Internal point of contact for enrollment and benefits questions</p>
              </section>

              <FormField
                control={form.control}
                name="contact_person"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>HR contact name</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          disabled={!editing}
                          placeholder="e.g. Ramesh Subramaniam"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="contact_email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>HR contact email</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          type="email"
                          disabled={!editing}
                          placeholder="rm@insurer.com"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="contact_phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>HR contact Phone</FormLabel>
                    <FormControl>
                      {isLoading ? (
                        <Skeleton className={SKELETON_CSS} />
                      ) : (
                        <Input
                          {...field}
                          disabled={!editing}
                          placeholder="+91 XXXXX XXXXX"
                          className={FIELD_CLASSNAME}
                        />
                      )}
                    </FormControl>
                  </FormItem>
                )}
              />
            </fieldset>
          </form>
        </Form>
      )}
    </SectionCard>
  );
}
