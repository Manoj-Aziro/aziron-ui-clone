import { CheckCircle2, User, Wrench } from 'lucide-react';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import CycleBatchNotice from './cycle-metrics/CycleBatchNotice';
import CycleMetricsGrid from './cycle-metrics/CycleMetricsGrid';
import CycleTimeline from './cycle-metrics/CycleTimeline';
import CurrentBatchQueue from './cycle-metrics/CurrentBatchQueue';
import NextCycleBanner from './cycle-metrics/NextCycleBanner';

const METRICS = [
  {
    id: 'volume',
    icon: User,
    label: 'Current Cycle Volume',
    value: '12',
    subtitle: 'Submissions queued',
  },
  {
    id: 'delta',
    icon: FlowTileIcon,
    label: 'vs Previous Cycle',
    value: '18',
    subtitle: 'Apr C2 submissions',
    trend: '33%',
  },
  {
    id: 'completion',
    icon: CheckCircle2,
    label: 'Cycle Completion',
    value: '67%',
    subtitle: 'Of expected submissions',
  },
  {
    id: 'cost',
    icon: Wrench,
    label: 'Est. Cycle Cost',
    value: '$284k',
    subtitle: 'Projected insurance cost',
  },
];

const TIMELINE_STEPS = [
  {
    id: 'c1-open',
    date: 'May 1',
    title: 'C1 Opens',
    primarySub: 'Enrollment',
    secondarySub: 'begins',
    status: 'complete',
  },
  {
    id: 'mid-cycle',
    date: 'May 7',
    title: 'Mid-Cycle',
    primarySub: '12',
    secondarySub: 'submissions so far',
    status: 'complete',
  },
  {
    id: 'today',
    date: 'May 14',
    title: 'Today',
    primarySub: '1 day to cutoff',
    secondarySub: '',
    status: 'current',
  },
  {
    id: 'cutoff',
    date: 'May 15',
    title: 'C1 Cutoff',
    primarySub: 'Processing',
    secondarySub: 'begins',
    status: 'warning',
  },
  {
    id: 'c2-open',
    date: 'May 15',
    title: 'C2 Opens',
    primarySub: 'Next cycle',
    secondarySub: 'starts',
    status: 'upcoming',
  },
  {
    id: 'month-end',
    date: 'May 31',
    title: 'C2 Cutoff',
    primarySub: 'Month end',
    secondarySub: '',
    status: 'upcoming',
  },
];

const BATCH_EMPLOYEES = [
  {
    id: 1,
    name: 'Carla Ruiz',
    department: 'Finance',
    plan: 'Couple',
    submitted: 'May 3',
    status: 'Under Clarification',
    estCost: '$610',
  },
  {
    id: 2,
    name: 'David Chen',
    department: 'HR',
    plan: 'Individual',
    submitted: 'May 7',
    status: 'Submitted',
    estCost: '$340',
  },
  {
    id: 3,
    name: 'Iris Nakamura',
    department: 'Engineering',
    plan: 'Individual',
    submitted: 'May 10',
    status: 'Submitted',
    estCost: '$340',
  },
  {
    id: 4,
    name: 'Nathan Torres',
    department: 'Sales',
    plan: 'Couple',
    submitted: 'May 5',
    status: 'Under Clarification',
    estCost: '$610',
  },
  {
    id: 5,
    name: 'Olivia Nguyen',
    department: 'Legal',
    plan: 'Individual',
    submitted: 'May 9',
    status: 'Submitted',
    estCost: '$340',
  },
];

export default function InsuranceCycleMetricsSection() {
  return (
    <section className="rounded-2xl bg-muted/40 p-4 ring-1 ring-border md:p-6">
      <CycleMetricsGrid metrics={METRICS} />

      <div className="mt-4 space-y-4">
        <CycleBatchNotice
          title="Batch Processing Logic"
          message="All submissions received between May 1 - May 15 are batched together. Even if an employee submits on May 2nd, their request will not be processed until the cycle cutoff on May 15. This consolidates requests for operational and financial processing."
        />

        <CycleTimeline monthLabel="May 2026" steps={TIMELINE_STEPS} />

        <CurrentBatchQueue employees={BATCH_EMPLOYEES} processingDate="May 15, 2026" />

        <NextCycleBanner
          title="Next: Cycle 2 — May 2026"
          dateRange="May 15 → May 31"
          opensOn="May 15, 2026"
        />
      </div>
    </section>
  );
}
