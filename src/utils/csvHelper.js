import { CURRENCY_CONFIG } from '@/constants';
import { downloadBlob } from './download-util';

const CSV_FORMULA_PREFIX_PATTERN = /^[=+\-@]/;
const EXCEL_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DEFAULT_EXCEL_SHEET_NAME = 'Export';
const DEFAULT_CURRENCY = 'USD';

const sanitizeCsvString = (value) => {
  if (typeof value !== 'string') return value;
  return CSV_FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value;
};

const escapeCsvQuotes = (value) => String(value).replaceAll('"', '""');

const normalizeDataArray = (data) => {
  if (!data) return [];
  return Array.isArray(data) ? data : [data];
};

const resolveKeys = (dataArray) => {
  const firstRow = dataArray[0];
  return firstRow && typeof firstRow === 'object' ? Object.keys(firstRow) : [];
};

const resolveHeaders = (keys, headerMap = {}) => keys.map((key) => headerMap[key] || key);

const normalizeColumnName = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const EXCLUDED_MONEY_COLUMN_PATTERN =
  /\b(currency|count|period|days?|date|rate|percentage|percent|status|number|no)\b/;
const MONEY_COLUMN_PATTERN =
  /\b(amount|outstanding|revenue|reimbursement|balance|subtotal|payment|paid|credit)\b/;

const isMoneyColumn = (key, header, currencyColumns) => {
  const normalizedKey = normalizeColumnName(key);
  const normalizedHeader = normalizeColumnName(header);
  const currencyColumnList = Array.isArray(currencyColumns)
    ? currencyColumns
    : currencyColumns
      ? [currencyColumns]
      : null;
  const normalizedColumns = currencyColumnList?.map(normalizeColumnName) ?? null;

  if (normalizedColumns?.length) {
    return (
      normalizedColumns.includes(normalizedKey) || normalizedColumns.includes(normalizedHeader)
    );
  }

  if (EXCLUDED_MONEY_COLUMN_PATTERN.test(normalizedHeader)) return false;
  return MONEY_COLUMN_PATTERN.test(normalizedKey) || MONEY_COLUMN_PATTERN.test(normalizedHeader);
};

const normalizeCurrency = (currency) => {
  const normalized = String(currency || DEFAULT_CURRENCY)
    .trim()
    .toUpperCase();
  return CURRENCY_CONFIG[normalized] ? normalized : DEFAULT_CURRENCY;
};

const resolveRowCurrency = (row, fallbackCurrency) =>
  normalizeCurrency(
    row?.Currency ??
      row?.currency ??
      row?.['Currency Code'] ??
      row?.currency_code ??
      fallbackCurrency ??
      DEFAULT_CURRENCY
  );

const getExcelCurrencyFormat = (currency) => {
  const config = CURRENCY_CONFIG[normalizeCurrency(currency)] || CURRENCY_CONFIG[DEFAULT_CURRENCY];
  return `"${config.symbol}"#,##0.00`;
};

const parseExcelNumber = (value) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (value instanceof Number) {
    return parseExcelNumber(value.valueOf());
  }

  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().replace(/[^0-9.-]/g, '');
  if (!normalized || normalized === '-' || normalized === '.' || normalized === '-.') {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
};

const formatCsvValue = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return `"${value.toISOString()}"`;
  }
  if (value instanceof String || value instanceof Number || value instanceof Boolean) {
    return formatCsvValue(value.valueOf());
  }
  if (typeof value === 'string') {
    const sanitized = sanitizeCsvString(value);
    return `"${escapeCsvQuotes(sanitized)}"`;
  }
  if (typeof value === 'object') {
    return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
  }
  return `"${escapeCsvQuotes(value)}"`;
};

const formatExcelValue = (value, shouldFormatAsMoney) => {
  if (value === null || value === undefined) return '';

  if (shouldFormatAsMoney) {
    const parsed = parseExcelNumber(value);
    if (parsed !== null) return parsed;
  }

  if (value instanceof Date) return value;
  if (value instanceof String || value instanceof Number || value instanceof Boolean) {
    return formatExcelValue(value.valueOf(), shouldFormatAsMoney);
  }
  if (typeof value === 'string') return sanitizeCsvString(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
};

const ensureExcelFilename = (filename = 'data.xlsx') => {
  const normalized = String(filename || 'data.xlsx').trim() || 'data.xlsx';
  return normalized.replace(/\.[^.]+$/, '') + '.xlsx';
};

const buildExcelWorkbook = (XLSX, data, options = {}) => {
  const {
    headerMap = {},
    sheetName = DEFAULT_EXCEL_SHEET_NAME,
    currency,
    currencyColumns = null,
  } = options;
  const dataArray = normalizeDataArray(data);
  const keys = resolveKeys(dataArray);
  const headers = resolveHeaders(keys, headerMap);
  const moneyColumns = keys.map((key, index) =>
    isMoneyColumn(key, headers[index], currencyColumns)
  );
  const worksheetRows = [
    headers.map((header) => sanitizeCsvString(String(header))),
    ...dataArray.map((row) =>
      keys.map((key, index) => formatExcelValue(row?.[key], moneyColumns[index]))
    ),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);

  dataArray.forEach((row, rowIndex) => {
    const rowCurrency = resolveRowCurrency(row, currency);
    moneyColumns.forEach((shouldFormatAsMoney, columnIndex) => {
      if (!shouldFormatAsMoney) return;

      const cellAddress = XLSX.utils.encode_cell({ r: rowIndex + 1, c: columnIndex });
      const cell = worksheet[cellAddress];
      if (cell?.t === 'n') {
        cell.z = getExcelCurrencyFormat(rowCurrency);
      }
    });
  });

  worksheet['!cols'] = headers.map((header, columnIndex) => {
    const maxLength = dataArray.reduce((max, row) => {
      const value = row?.[keys[columnIndex]];
      return Math.max(max, String(value ?? '').length);
    }, String(header).length);

    return { wch: Math.min(Math.max(maxLength + 2, 12), 36) };
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName || DEFAULT_EXCEL_SHEET_NAME);
  return workbook;
};

export const generateCsv = (data, headerMap = {}) => {
  const dataArray = normalizeDataArray(data);
  if (!dataArray.length) return '';

  const keys = resolveKeys(dataArray);
  const headers = resolveHeaders(keys, headerMap);

  // Build CSV rows
  const csvRows = [
    headers.map((header) => formatCsvValue(header)).join(','),
    ...dataArray.map((row) => keys.map((k) => formatCsvValue(row[k])).join(',')),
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

export const generateExcelWorkbook = async (data, options = {}) => {
  const XLSX = await import('xlsx');
  return buildExcelWorkbook(XLSX, data, options);
};

export const downloadExcel = async (data, filename = 'data.xlsx', options = {}) => {
  const XLSX = await import('xlsx');
  const workbook = buildExcelWorkbook(XLSX, data, options);
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], { type: EXCEL_MIME_TYPE });

  downloadBlob(blob, ensureExcelFilename(filename));
};
