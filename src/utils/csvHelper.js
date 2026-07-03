const CSV_FORMULA_PREFIX_PATTERN = /^[=+\-@]/;

const sanitizeCsvString = (value) => {
  if (typeof value !== 'string') return value;
  return CSV_FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value;
};

const escapeCsvQuotes = (value) => String(value).replaceAll('"', '""');

export const generateCsv = (data, headerMap = {}) => {
  if (!data) return '';

  // Ensure we have an array of objects
  const dataArray = Array.isArray(data) ? data : [data];
  if (!dataArray.length) return '';

  const firstRow = dataArray[0];
  const keys = Object.keys(firstRow);

  // Map keys to header names
  const headers = keys.map((key) => headerMap[key] || key);

  // Function to safely format a value for CSV
  const formatValue = (value) => {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) {
      return `"${value.toISOString()}"`;
    }
    if (value instanceof String || value instanceof Number || value instanceof Boolean) {
      return formatValue(value.valueOf());
    }
    if (typeof value === 'string') {
      const sanitized = sanitizeCsvString(value);
      return `"${escapeCsvQuotes(sanitized)}"`;
    }
    if (typeof value === 'object') {
      return `"${JSON.stringify(value).replaceAll('"', '""')}"`;
    }
    return `"${escapeCsvQuotes(value)}"`;
  };

  // Build CSV rows
  const csvRows = [
    headers.map((header) => formatValue(header)).join(','),
    ...dataArray.map((row) => keys.map((k) => formatValue(row[k])).join(',')),
  ];

  return csvRows.join('\n');
};

export const downloadCsv = (csv, filename = 'data.csv') => {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
