import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  toastError: vi.fn(),
  sanitize: vi.fn((html) => html),
  getTemplateComponent: vi.fn(),
  getDownloadTemplateComponent: vi.fn(),
  toBlob: vi.fn(),
  docxToBlob: vi.fn(),
  pdfFn: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { error: (...args) => mocks.toastError(...args) } }));
vi.mock('dompurify', () => ({ default: { sanitize: (...args) => mocks.sanitize(...args) } }));
vi.mock('@/constants', () => ({
  DOCUMENT_FILE_TYPES: { PDF: 'pdf', DOCX: 'docx' },
  ENV_VALUE: 'production',
  MB: 1024 * 1024,
  MIME_TYPES_MAP: { 'application/pdf': 'pdf' },
  DOCUMENT_ACTION_TYPES: { DOWNLOAD: 'download' },
  CURRENCY_CONFIG: {
    USD: { locale: 'en-US', currency: 'USD', symbol: '$' },
    INR: { locale: 'en-IN', currency: 'INR', symbol: '₹' },
    AUD: { locale: 'en-AU', currency: 'AUD', symbol: 'A$' },
    EURO: { locale: 'en-GB', currency: 'EUR', symbol: '€' },
    EUR: { locale: 'en-GB', currency: 'EUR', symbol: '€' },
    GBP: { locale: 'en-GB', currency: 'GBP', symbol: '£' },
  },
  TEMPLATE_REGISTRY: {
    resume: {
      professional: {
        preview: () => 'PreviewComp',
        metadata: { label: 'Professional' },
      },
    },
  },
}));
vi.mock('@react-pdf/renderer', () => ({
  pdf: (...args) => mocks.pdfFn(...args),
}));
vi.mock('docx', () => ({ Packer: { toBlob: (...args) => mocks.docxToBlob(...args) } }));
vi.mock('@/templates/resume/download/pdf/professionalDlTemplate', () => ({
  default: () => null,
}));
vi.mock('@/templates/resume/download/docx/professionalDlTemplate', () => ({
  default: () => ({ sections: [] }),
}));

import {
  convertToBase64,
  formatStatus,
  getConvertedFilename,
  getFileExtension,
  isAbortError,
  logIfNotProd,
  normalizeFileType,
  sanitizeFileName,
  sanitizeHTML,
  validateFile,
} from '../index';
import { downloadCsv, downloadExcel, generateCsv, generateExcelWorkbook } from '../csvHelper';
import {
  getAvailableTemplates,
  getDownloadTemplateComponent,
  getTemplateComponent,
  getTemplateMetadata,
} from '../template-util';
import { downloadBlob, downloadDocx, downloadPdf } from '../download-util';
import { generateDocumentPdfBlob } from '../generators/document-pdf-generator';

describe('csv/template/download/misc utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    global.URL.createObjectURL = vi.fn(() => 'blob:url');
    global.URL.revokeObjectURL = vi.fn();

    const click = vi.fn();
    const anchor = { href: '', setAttribute: vi.fn(), click, style: {}, download: '' };
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'a') return anchor;
      return document.createElement(tag);
    });
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});

    global.window.FileReader = class {
      readAsDataURL(file) {
        this.result = `data:text/plain;base64,${file.name}`;
        setTimeout(() => {
          if (this.onload) this.onload();
        }, 0);
      }
    };
  });

  it('generates and downloads CSV safely', () => {
    const csv = generateCsv(
      [
        {
          a: '=formula',
          b: new Date('2020-01-01T00:00:00Z'),
          c: { x: 1 },
          d: new String('boxed'),
          e: new Number(9),
          f: new Boolean(true),
        },
        { a: 'ok', b: null, c: 2, d: 'x', e: 1, f: false },
      ],
      { a: 'A' }
    );
    expect(csv).toContain("'=formula");
    expect(csv).toContain('2020-01-01T00:00:00.000Z');
    expect(csv).toContain('"boxed"');
    expect(csv).toContain('"9"');
    expect(csv).toContain('"true"');
    expect(csv.startsWith('"A"')).toBe(true);

    expect(generateCsv([])).toBe('');
    expect(generateCsv(null)).toBe('');

    downloadCsv(csv, 'x.csv');
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('generates and downloads Excel with numeric currency cells', async () => {
    const workbook = await generateExcelWorkbook([
      {
        Name: '=invoice',
        Amount: '100.25',
        Currency: 'INR',
        Count: '2',
      },
    ]);
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    expect(worksheet.A2.v).toBe("'=invoice");
    expect(worksheet.B2.v).toBe(100.25);
    expect(worksheet.B2.t).toBe('n');
    expect(worksheet.B2.z).toContain('₹');
    expect(worksheet.D2.z).toBeUndefined();

    await downloadExcel([{ Amount: '42.50', Currency: 'USD' }], 'report.csv');
    const anchor = document.createElement.mock.results.find((result) => result.value?.click)?.value;
    expect(anchor.download).toBe('report.xlsx');
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('resolves template metadata/list/component and missing download loader', async () => {
    expect(getTemplateComponent('resume', 'professional', 'preview')).toBeTypeOf('function');
    expect(getTemplateMetadata('resume', 'professional')).toEqual({ label: 'Professional' });
    expect(getAvailableTemplates('resume')).toEqual([
      expect.objectContaining({ id: 'professional', label: 'Professional' }),
    ]);

    const missing = await getDownloadTemplateComponent('resume', 'missing', 'pdf');
    expect(missing).toBeNull();

    expect(getTemplateMetadata('resume', 'missing')).toBeNull();
    expect(getAvailableTemplates('missing')).toEqual([]);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(getTemplateComponent('resume', 'missing', 'preview')).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();

    const loadedDocxTemplate = await getDownloadTemplateComponent('resume', 'professional', 'docx');
    expect(typeof loadedDocxTemplate).toBe('function');
  });

  it('downloads pdf/docx blobs and handles missing data/template gracefully', async () => {
    const pdfBlob = new Blob(['pdf']);
    const docxBlob = new Blob(['docx']);

    mocks.pdfFn.mockReturnValue({ toBlob: vi.fn().mockResolvedValue(pdfBlob) });
    mocks.docxToBlob.mockResolvedValue(docxBlob);

    const DownloadComp = ({ documentData }) => React.createElement('div', null, documentData?.x);

    vi.spyOn(await import('../template-util'), 'getDownloadTemplateComponent')
      .mockResolvedValueOnce(DownloadComp)
      .mockResolvedValueOnce(DownloadComp)
      .mockResolvedValueOnce(null);

    await downloadPdf({ metadata: { title: 'MyFile.pdf' }, x: 1 }, 'resume', 'professional');
    await downloadDocx({ metadata: { filename: 'DocName.docx' }, x: 1 }, 'resume', 'professional');

    expect(URL.createObjectURL).toHaveBeenCalled();

    // missing template branch
    await downloadPdf({ metadata: { title: 'X' } }, 'resume', 'professional');

    // no data branches
    await downloadPdf(null, 'resume', 'professional');
    await downloadDocx(null, 'resume', 'professional');
  });

  it('handles download failures without throwing', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    mocks.pdfFn.mockReturnValue({ toBlob: vi.fn().mockRejectedValue(new Error('pdf fail')) });
    mocks.docxToBlob.mockRejectedValue(new Error('docx fail'));

    const DownloadComp = ({ documentData }) => React.createElement('div', null, documentData?.x);
    vi.spyOn(await import('../template-util'), 'getDownloadTemplateComponent')
      .mockResolvedValueOnce(DownloadComp)
      .mockResolvedValueOnce(async () => ({}));

    await expect(
      downloadPdf({ metadata: { title: 'Err.pdf' }, x: 1 }, 'resume', 'professional')
    ).resolves.toBeUndefined();
    await expect(
      downloadDocx({ metadata: { title: 'Err.docx' }, x: 1 }, 'resume', 'professional')
    ).resolves.toBeUndefined();

    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('generates pdf blob from template component and validates helper utils', async () => {
    const blob = new Blob(['x']);
    mocks.pdfFn.mockReturnValue({ toBlob: vi.fn().mockResolvedValue(blob) });

    const Comp = ({ documentData }) => React.createElement('div', null, documentData?.title);
    const generated = await generateDocumentPdfBlob({ title: 'Doc' }, Comp);
    expect(generated).toBe(blob);

    await expect(generateDocumentPdfBlob(null, Comp)).rejects.toThrow('Document data is required');
    await expect(generateDocumentPdfBlob({ title: 'Doc' }, null)).rejects.toThrow(
      'Template component is required'
    );

    expect(sanitizeHTML('<b>x</b>')).toBe('<b>x</b>');
    expect(formatStatus('active')).toBe('Active');
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError({ name: 'AbortError' })).toBe(true);
    expect(isAbortError({ message: 'Aborted' })).toBe(true);
    expect(getFileExtension('a.PDF')).toBe('.pdf');
    expect(getFileExtension('noext')).toBe('');
    expect(sanitizeFileName('bad<>name?.pdf')).toContain('bad__name_.pdf');
    expect(sanitizeFileName('')).toBe('document.pdf');
    expect(sanitizeFileName('a'.repeat(70) + '.pdf')).toContain('...');
    expect(normalizeFileType('application/pdf')).toBe('pdf');
    expect(normalizeFileType('docx')).toBe('docx');
    expect(normalizeFileType('')).toBe('pdf');
    expect(getConvertedFilename('x.docx', 'pdf')).toBe('x-converted.pdf');
    expect(getConvertedFilename(null, 'docx')).toBe('document-converted.docx');

    const valid = validateFile(new File(['a'], 'a.pdf', { type: 'application/pdf' }), {
      maxSizeMB: 1,
      allowedMimeTypes: ['application/pdf'],
      acceptedExtensions: '.pdf',
    });
    expect(valid).toBeNull();

    const tooBig = validateFile(new File(['a'.repeat(10)], 'a.pdf', { type: 'application/pdf' }), {
      maxSizeMB: 0,
      allowedMimeTypes: ['application/pdf'],
      acceptedExtensions: '.pdf',
    });
    expect(tooBig).toContain('exceeds');

    const invalidType = validateFile(new File(['a'], 'a.exe', { type: '' }), {
      maxSizeMB: 5,
      allowedMimeTypes: ['application/pdf'],
      acceptedExtensions: '.pdf,.docx',
    });
    expect(invalidType).toContain('Invalid file type');

    const fallbackExtValid = validateFile(new File(['a'], 'a.docx', { type: '' }), {
      maxSizeMB: 5,
      allowedMimeTypes: ['application/pdf'],
      acceptedExtensions: '.pdf,.docx',
    });
    expect(fallbackExtValid).toBeNull();

    const base64 = await convertToBase64(new File(['abc'], 'f.txt', { type: 'text/plain' }));
    expect(base64).toContain('f.txt');

    logIfNotProd('generic', 'dev-only');
    expect(mocks.toastError).toHaveBeenCalled();

    downloadBlob(new Blob(['z']), 'z.txt');
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});
