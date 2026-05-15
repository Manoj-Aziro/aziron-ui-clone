import {
  activeEnroll,
  completed,
  drafts,
  dropOffs,
  pendingEnroll,
  totalInvited,
} from './constants';
import { CheckCircle2, Clock, FileText, UserCheck, Users, UserX } from 'lucide-react';
import { MetricCard } from '../common/MetricCard';
import SectionHeading from '../common/SectionHeading';

const METRICS = [
  {
    icon: Users,
    label: 'Total Invitations',
    value: totalInvited,
    sub: 'All employees',
    color: '#2563eb',
    bg: '#eff6ff',
  },
  {
    icon: UserCheck,
    label: 'Active Enrollments',
    value: activeEnroll,
    sub: `${Math.round((activeEnroll / totalInvited) * 100)}% enrolled`,
    color: '#059669',
    bg: '#ecfdf5',
    trend: 8,
  },
  {
    icon: Clock,
    label: 'Pending',
    value: pendingEnroll,
    sub: 'Awaiting action',
    color: '#ea580c',
    bg: '#fff7ed',
  },
  {
    icon: FileText,
    label: 'Drafts Saved',
    value: drafts,
    sub: 'In progress',
    color: '#7c3aed',
    bg: '#f5f3ff',
  },
  {
    icon: CheckCircle2,
    label: 'Completed',
    value: completed,
    sub: 'Approved & closed',
    color: '#059669',
    bg: '#ecfdf5',
    trend: 12,
  },
  {
    icon: UserX,
    label: 'Drop-offs',
    value: dropOffs,
    sub: 'Expired / not accessed',
    color: '#dc2626',
    bg: '#fef2f2',
  },
];

export default function EnrollmentMetrics() {
  return (
    <div className="space-y-5">
      <div>
        <SectionHeading icon={Users} label="Enrollment Metrics" />

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {METRICS.map((met) => (
            <MetricCard key={met.label} {...met} isLoading={false} isError={false} />
          ))}
        </div>
      </div>
    </div>
  );
}
