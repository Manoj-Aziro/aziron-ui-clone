import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchCustomer } from '@/redux/slices/customerSlice';
import { getErrorMessage } from '@/lib/getErrorMessage';

const hasDisplayValue = (value) => value !== null && value !== undefined && value !== '';

const DetailField = ({ label, value }) => (
  <div>
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="font-medium">{hasDisplayValue(value) ? value : '-'}</p>
  </div>
);

export default function InvoiceCustomerDetail() {
  const { customerId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { currentCustomer } = useSelector((state) => state.customer);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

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

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <Button variant="ghost" onClick={() => navigate('/invoice-customers')}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Customers
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {customer?.name || 'Customer Details'}
        </h1>
        <p className="text-sm text-muted-foreground">Read-only customer details.</p>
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
