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

  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);

  const endStr = end.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  return endStr;
};

const getBatchStatus = (batchMonth) => {
  if (!batchMonth) return 'unknown';
  const now = new Date();
  const monthStart = new Date(batchMonth);
  const monthEnd = new Date(
    monthStart.getFullYear(),
    monthStart.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );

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
  const response = await apiClient.get(API_ENDPOINTS.GMI.ADMIN_BATCHES);
  const raw = response?.data || response || {};
  const batches = Array.isArray(raw.batches) ? raw.batches : [];
  return batches.map(transformBatch);
}

/**
 * Update batch configurations.
 * TODO: replace with actual API call when backend supports it.
 */
export async function updateBatchConfigs(data) {
  return data;
}
