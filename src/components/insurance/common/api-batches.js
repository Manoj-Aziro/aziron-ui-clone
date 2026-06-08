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
  return end.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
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

function getMonthAndYear(dateStr) {
  const [month, year] = new Date(dateStr)
    .toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    .split(' ');
  return { month, year };
}

/**
 * Fetch batch configurations from the admin API.
 * Returns { data: { year: { month: { batch_1, batch_2, batch_month } } }, monthPickerData: { minDate, maxDate, value } }
 */
export async function fetchBatchConfigs() {
  const response = await apiClient.get(API_ENDPOINTS.GMI.ADMIN_BATCHES);
  const raw = response?.data || response || {};

  if (!raw) throw new Error('No batch configuration data found');

  // Fallback: transform old flat batches array into nested structure
  const batches = Array.isArray(raw.batches) ? raw.batches : [];

  const now = new Date().getTime();

  const res = {
    monthPickerData: {
      minDate: null,
      maxDate: null,
      value: null,
      latestBatch: null,
    },
    data: {},
  };

  let initialized = false;

  batches.forEach((el) => {
    const { month, year } = getMonthAndYear(el.batch_month);
    const { batch_name, batch_month } = el;

    if (!initialized) {
      res.monthPickerData.value = batch_month;
      res.monthPickerData.minDate = batch_month;
      res.monthPickerData.maxDate = batch_month;
      res.monthPickerData.latestBatch = batch_name;
    } else {
      const batchTime = new Date(batch_month).getTime();
      if (batchTime < new Date(res.monthPickerData.minDate).getTime()) {
        res.monthPickerData.minDate = batch_month;
      }

      if (batchTime > new Date(res.monthPickerData.maxDate).getTime()) {
        res.monthPickerData.maxDate = batch_month;
      }

      if (batchTime <= now && batchTime >= new Date(res.monthPickerData.value).getTime()) {
        res.monthPickerData.value = batch_month;
        res.monthPickerData.latestBatch =
          batch_name === 'batch_2' ? batch_name : res.monthPickerData.latestBatch;
      }
    }

    initialized = true;

    if (!res.data[year]) {
      res.data[year] = {};
    }

    if (!res.data[year][month]) {
      res.data[year][month] = { batch_month };
    }

    res.data[year][month][batch_name] = batch_name;
  });
  console.log(res);

  return res;
}

export function getMonthConfig(batchConfigs, date) {
  if (!batchConfigs?.data || !date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const year = String(d.getFullYear());
  const month = d.toLocaleDateString('en-US', { month: 'short' });
  return batchConfigs.data[year]?.[month] || null;
}

export function buildBatchConfig(monthConfig, batchName) {
  if (!monthConfig || !batchName || !monthConfig[batchName]) return null;
  return {
    id: batchName,
    label: formatBatchLabel(batchName),
    dateRange: formatBatchDateRange(monthConfig.batch_month),
    status: getBatchStatus(monthConfig.batch_month),
    batchName: batchName,
    batchMonth: monthConfig.batch_month,
  };
}

export function getActiveBatchConfig(batchConfigs, batchName, date) {
  const monthConfig = getMonthConfig(batchConfigs, date);
  return buildBatchConfig(monthConfig, batchName);
}

export function getBatchList(batchConfigs) {
  if (Array.isArray(batchConfigs)) return batchConfigs;
  if (!batchConfigs?.data) return [];
  const list = [];
  Object.entries(batchConfigs.data).forEach(([, months]) => {
    Object.entries(months).forEach(([, config]) => {
      ['batch_1', 'batch_2'].forEach((key) => {
        if (config[key]) {
          const batch = buildBatchConfig(config, key);
          if (batch) list.push(batch);
        }
      });
    });
  });
  return list.sort((a, b) => new Date(a.batchMonth).getTime() - new Date(b.batchMonth).getTime());
}

/**
 * Update batch configurations.
 * TODO: replace with actual API call when backend supports it.
 */
export async function updateBatchConfigs(data) {
  return data;
}
