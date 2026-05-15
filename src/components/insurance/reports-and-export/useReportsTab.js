import { useState } from 'react';

const REPORT_TYPES = [
  {
    id: 'excel',
    icon: 'FileSpreadsheet',
    label: 'Excel Export',
    desc: 'Full data export as .xlsx with all employee records and statuses',
    color: '#059669',
    bg: '#ecfdf5',
  },
  {
    id: 'cycle',
    icon: 'RefreshCw',
    label: 'Cycle-wise Report',
    desc: 'Submission volume, completion %, and cost estimates per cycle',
    color: '#2563eb',
    bg: '#eff6ff',
  },
  {
    id: 'daily',
    icon: 'Calendar',
    label: 'Daily Operational',
    desc: 'Day-by-day submission counts and status changes',
    color: '#7c3aed',
    bg: '#f5f3ff',
  },
  {
    id: 'dept',
    icon: 'Building2',
    label: 'Department Summary',
    desc: 'Per-department enrollment rates, costs, and pending actions',
    color: '#d97706',
    bg: '#fffbeb',
  },
  {
    id: 'status',
    icon: 'ClipboardList',
    label: 'Submission Status',
    desc: 'Breakdown by status — approved, pending, rejected, clarification',
    color: '#ea580c',
    bg: '#fff7ed',
  },
  {
    id: 'financial',
    icon: 'DollarSign',
    label: 'Financial Estimation',
    desc: 'Projected insurance liability and cost per cycle for Finance team',
    color: '#0891b2',
    bg: '#ecfeff',
  },
];

export function useReportsTab() {
  const [dateFrom, setDateFrom] = useState('2026-05-01');
  const [dateTo, setDateTo] = useState('2026-05-15');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [generating, setGenerating] = useState(null);

  const handleGenerate = (type) => {
    setGenerating(type);
    setTimeout(() => setGenerating(null), 1800);
  };

  const activeFilters = [
    { type: 'date', value: `${dateFrom} → ${dateTo}`, show: true },
    { type: 'dept', value: deptFilter, show: deptFilter !== 'all' },
    { type: 'status', value: statusFilter, show: statusFilter !== 'all' },
  ];

  return {
    filters: {
      dateFrom,
      setDateFrom,
      dateTo,
      setDateTo,
      deptFilter,
      setDeptFilter,
      statusFilter,
      setStatus,
      category,
      setCategory,
    },
    generating,
    handleGenerate,
    reportTypes: REPORT_TYPES,
    activeFilters,
  };
}
