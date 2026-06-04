import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

const formatBatchLabel = (raw) => {
  if (!raw) return 'Batch';
  const cleaned = String(raw).replace(/_/g, ' ').trim();
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
};

const formatBatchDateRange = (batchMonth) => {
  if (!batchMonth) return '-';
  const date = new Date(batchMonth);
  if (Number.isNaN(date.getTime())) return String(batchMonth);

  const monthName = date.toLocaleDateString('en-US', { month: 'short' });
  const year = date.getFullYear();
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const startStr = start.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  const endStr = end.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

  return `${startStr} – ${endStr}`;
};

const getBatchStatus = (batchMonth) => {
  if (!batchMonth) return 'unknown';
  const now = new Date();
  const monthStart = new Date(batchMonth);
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0, 23, 59, 59, 999);

  if (now < monthStart) return 'upcoming';
  if (now > monthEnd) return 'completed';
  return 'active';
};

const transformBatch = (batch) => ({
  id: batch.batch_name,
  label: formatBatchLabel(batch.batch_name),
  dateRange: formatBatchDateRange(batch.batch_month),
  status: getBatchStatus(batch.batch_month),
  batchName: batch.batch_name,
  batchMonth: batch.batch_month,
});

/**
 * Fetch batch configurations from the admin API.
 */
export async function fetchBatchConfigs() {
  try {
    const response = await apiClient.get(API_ENDPOINTS.GMI.ADMIN_BATCHES);
    const raw = response?.data || response || {};
    const batches = Array.isArray(raw.batches) ? raw.batches : [];
    return batches.map(transformBatch);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[fetchBatchConfigs] API error:', error);
    throw error;
  }
}

/**
 * Update batch configurations.
 * TODO: replace with actual API call when backend supports it.
 */
export async function updateBatchConfigs(data) {
  return data;
}
