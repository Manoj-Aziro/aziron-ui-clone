import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchProject } from '@/redux/slices/projectSlice';
import { fetchAllCustomers } from '@/redux/slices/customerSlice';
import { getErrorMessage } from '@/lib/getErrorMessage';

const hasDisplayValue = (value) => value !== null && value !== undefined && value !== '';

const DetailField = ({ label, value }) => (
  <div>
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="font-medium">{hasDisplayValue(value) ? value : '-'}</p>
  </div>
);

export default function InvoiceProjectDetail() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { currentProject } = useSelector((state) => state.project);
  const { allCustomers } = useSelector((state) => state.customer);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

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
        await Promise.all([
          dispatch(fetchProject(id)).unwrap(),
          dispatch(fetchAllCustomers()).unwrap(),
        ]);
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

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {project?.name || 'Project Details'}
        </h1>
        <p className="text-sm text-muted-foreground">Read-only project details.</p>
      </div>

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
          value={project?.billing_type === 'time_and_material' ? 'Time & Material' : 'Fixed Price'}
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
        <div className="md:col-span-2">
          <DetailField label="Notes" value={project?.notes || project?.description} />
        </div>
      </div>
    </section>
  );
}
