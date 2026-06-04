import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';
import { DEP_COLORS } from '../common/data';

/**
 * Transform raw batch-summary API response into shapes expected by Overview UI.
 */
export function transformBatchSummary(response, batchConfig = null) {
  const data = response?.data || response || {};

  const enrollments = Array.isArray(data.enrollments) ? data.enrollments : [];
  const ds = data.dependent_statistics || {};

  const employees = enrollments.map((e) => ({
    id: e.employee_id,
    name: e.employee_name,
    dept: e.department || e.designation || '',
    status: e.enrollment_status === 'submitted' ? 'approved' : 'not_accessed',
    cost: e.total_premium || 0,
    location: '',
    deadline: e.submitted_at || '',
    batch: data.batch_name,
    totalDependents: e.total_dependents || 0,
    dependents: e.dependents || [],
    email: e.email,
    designation: e.designation,
  }));

  const employeeDependents = {};
  enrollments.forEach((e) => {
    const counts = { spouse: 0, father: 0, mother: 0, children: 0 };
    (e.dependents || []).forEach((dep) => {
      if (dep === 'husband' || dep === 'wife') counts.spouse += 1;
      else if (dep === 'son' || dep === 'daughter') counts.children += 1;
      else if (dep === 'father') counts.father += 1;
      else if (dep === 'mother') counts.mother += 1;
    });
    employeeDependents[e.employee_id] = counts;
  });

  const metrics = {
    total: data.total_count || 0,
    completed: data.submitted_count || 0,
    pending: (data.total_count || 0) - (data.submitted_count || 0),
    missed: 0,
  };

  const rangePremium = data.total_premium || 0;
  const perfPct = Math.round(data.enrollment_coverage || 0);

  const depChartData = [
    { name: 'Spouse', value: (ds.husband || 0) + (ds.wife || 0), color: DEP_COLORS.spouse },
    { name: 'Father', value: ds.father || 0, color: DEP_COLORS.father },
    { name: 'Mother', value: ds.mother || 0, color: DEP_COLORS.mother },
    { name: 'Children', value: (ds.son || 0) + (ds.daughter || 0), color: DEP_COLORS.children },
  ];

  const batchInfo = batchConfig
    ? {
        ...batchConfig,
        totalPremium: data.total_premium || 0,
      }
    : null;

  return {
    employees,
    employeeDependents,
    metrics,
    rangePremium,
    perfPct,
    depChartData,
    batchInfo,
  };
}

export function normalizeBatchMonth(batchMonth) {
  if (!batchMonth) return '';
  if (/^\d{4}-\d{2}$/.test(batchMonth)) return batchMonth;
  // Extract YYYY-MM from ISO strings like 2026-06-01T00:00:00Z
  const match = String(batchMonth).match(/^(\d{4})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}`;
  return String(batchMonth).slice(0, 7);
}

/**
 * Fetch batch summary from the admin API.
 * Requires batch_name and batch_month query params.
 */
export async function fetchBatchSummary(batchName, batchMonth) {
  if (!batchName || !batchMonth) {
    throw new Error('batch_name and batch_month are required');
  }

  const normalizedMonth = normalizeBatchMonth(batchMonth);
  const url = API_ENDPOINTS.GMI.ADMIN_BATCH_SUMMARY(batchName, normalizedMonth);
  const response = await apiClient.get(url);
  return response;
}
