import { MetricCard } from '../common/MetricCard';
import { AlertTriangle, CheckCircle2, CircleSlash, ClipboardList, FileText, X } from 'lucide-react';
import SectionHeading from '../common/SectionHeading';

export default function ProcessingMetrics({
  underReview = 12,
  clarification = 5,
  approved = 30,
  closed = 20,
  rejected = 8,
}) {
  return (
    <div>
      <SectionHeading icon={ClipboardList} label="Processing Metrics" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <MetricCard
          icon={FileText}
          label="Under Review"
          value={underReview}
          sub="Awaiting processing"
          color="#2563eb"
          bg="#eff6ff"
        />
        <MetricCard
          icon={AlertTriangle}
          label="Clarification Pending"
          value={clarification}
          sub="Need more info"
          color="#d97706"
          bg="#fffbeb"
        />
        <MetricCard
          icon={CheckCircle2}
          label="Approved"
          value={approved}
          sub="Fully approved"
          color="#059669"
          bg="#ecfdf5"
          trend={5}
        />
        <MetricCard
          icon={X}
          label="Closed"
          value={closed}
          sub="Cases resolved"
          color="#64748b"
          bg="#f8fafc"
        />
        <MetricCard
          icon={CircleSlash}
          label="Rejected"
          value={rejected}
          sub="Requires follow-up"
          color="#dc2626"
          bg="#fef2f2"
        />
      </div>
    </div>
  );
}
