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
    if (typeof value === 'object') {
      // JSON stringify objects/arrays and escape quotes
      return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
    }
    // Escape quotes in strings
    return `"${String(value).replace(/"/g, '""')}"`;
  };

  // Build CSV rows
  const csvRows = [
    headers.join(','), // header row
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
};
