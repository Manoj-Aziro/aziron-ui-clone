import { arr, isRecord, propsOf, str } from '../helpers';

export const CHART_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#f97316',
  '#84cc16',
];

export const chartContainerClass =
  'overflow-x-auto rounded-md border border-border bg-background/80 p-3';

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeDatasetName = (dataset, index) =>
  str(dataset?.label || dataset?.name || `Series ${index + 1}`);

export const getCartesianConfig = (element) => {
  const props = propsOf(element);

  const dataRows = arr(props.data);
  if (dataRows.length > 0 && isRecord(dataRows[0])) {
    const xKey = str(props.xKey || 'label');
    const firstRow = dataRows[0];
    const allKeys = Object.keys(firstRow);
    const seriesKeys = arr(props.yKeys)
      .map((key) => str(key))
      .filter(Boolean);
    const resolvedSeriesKeys =
      seriesKeys.length > 0
        ? seriesKeys
        : allKeys.filter((key) => key !== xKey && typeof firstRow[key] === 'number');

    return {
      data: dataRows,
      xKey,
      seriesKeys: resolvedSeriesKeys.length > 0 ? resolvedSeriesKeys : ['value'],
    };
  }

  const labels = arr(props.labels);
  const propDatasets = arr(props.datasets);
  const propSeries = arr(props.series);
  const datasets = propDatasets.length > 0 ? propDatasets : propSeries;

  if (labels.length > 0 && datasets.length > 0) {
    const rows = labels.map((label, labelIndex) => {
      const row = { label: str(label) };

      datasets.forEach((dataset, datasetIndex) => {
        const key = normalizeDatasetName(dataset, datasetIndex);
        row[key] = toNumber(arr(dataset?.data)[labelIndex], 0);
      });

      return row;
    });

    return {
      data: rows,
      xKey: 'label',
      seriesKeys: datasets.map((dataset, index) => normalizeDatasetName(dataset, index)),
    };
  }

  const primitiveRows = dataRows.map((value, index) => ({
    label: `Item ${index + 1}`,
    value: toNumber(value, 0),
  }));

  return {
    data: primitiveRows,
    xKey: 'label',
    seriesKeys: ['value'],
  };
};

export const getPieConfig = (element) => {
  const props = propsOf(element);
  const dataRows = arr(props.data);

  if (dataRows.length > 0 && isRecord(dataRows[0])) {
    return dataRows.map((row, index) => {
      const r = isRecord(row) ? row : {};
      return {
        name: str(r.name || r.label || r.category || `Slice ${index + 1}`),
        value: toNumber(r.value, 0),
      };
    });
  }

  const labels = arr(props.labels);
  const datasets = arr(props.datasets);
  const firstDataset = datasets[0];

  if (labels.length > 0 && firstDataset) {
    return labels.map((label, index) => ({
      name: str(label),
      value: toNumber(arr(firstDataset?.data)[index], 0),
    }));
  }

  return [];
};

export const getRadarConfig = (element) => {
  const cartesian = getCartesianConfig(element);
  const { xKey, data, seriesKeys } = cartesian;

  const radarData = data.map((row, index) => ({
    subject: str(row?.[xKey] || `Item ${index + 1}`),
    ...seriesKeys.reduce((acc, key) => {
      acc[key] = toNumber(row?.[key], 0);
      return acc;
    }, {}),
  }));

  return {
    data: radarData,
    seriesKeys,
  };
};

export const getScatterConfig = (element) => {
  const props = propsOf(element);
  const pointRows = arr(props.points);
  const dataRows = arr(props.data);
  const points = pointRows.length > 0 ? pointRows : dataRows;

  if (points.length > 0 && isRecord(points[0])) {
    return points.map((point, index) => {
      const p = isRecord(point) ? point : {};
      return {
        x: toNumber(p.x ?? p.xValue ?? index),
        y: toNumber(p.y ?? p.value ?? 0),
      };
    });
  }

  const cartesian = getCartesianConfig(element);
  const firstSeriesKey = cartesian.seriesKeys[0] || 'value';

  return cartesian.data.map((row, index) => ({
    x: toNumber(index),
    y: toNumber(row?.[firstSeriesKey], 0),
  }));
};
