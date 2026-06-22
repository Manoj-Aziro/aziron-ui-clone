import { describe, it, expect } from 'vitest';

import {
  formatStatus,
  isAbortError,
  sanitizeHTML,
  getFileExtension,
  getExtensionFromMimeType,
  ensureFileNameExtension,
  sanitizeFileName,
  normalizeFileType,
  getConvertedFilename,
  validateFile,
} from '../index';

import { DOCUMENT_FILE_TYPES, MB, MIME_TYPES_MAP } from '@/constants';

describe('Utility Functions', () => {
  describe('formatStatus', () => {
    it('should capitalize the first letter', () => {
      expect(formatStatus('active')).toBe('Active');

      expect(formatStatus('pending')).toBe('Pending');

      expect(formatStatus('completed')).toBe('Completed');
    });

    it('should handle single character strings', () => {
      expect(formatStatus('a')).toBe('A');
    });

    it('should handle already capitalized strings', () => {
      expect(formatStatus('Active')).toBe('Active');
    });
  });

  describe('isAbortError', () => {
    it('should return true for standard AbortError', () => {
      const error = new Error('Request aborted');
      error.name = 'AbortError';
      expect(isAbortError(error)).toBe(true);
    });

    it('should return true for custom abort message', () => {
      const error = { message: 'Aborted' };
      expect(isAbortError(error)).toBe(true);
    });

    it('should return false for non-abort errors', () => {
      const error = new Error('Network error');
      expect(isAbortError(error)).toBe(false);
    });

    it('should return false for null or undefined', () => {
      expect(isAbortError(null)).toBe(false);
      expect(isAbortError(undefined)).toBe(false);
    });

    it('should return false for non-error objects', () => {
      expect(isAbortError({ foo: 'bar' })).toBe(false);
      expect(isAbortError('error string')).toBe(false);
      expect(isAbortError(123)).toBe(false);
    });

    it('should handle error objects with different message values', () => {
      expect(isAbortError({ message: 'Something else' })).toBe(false);
      expect(isAbortError({ message: 'aborted' })).toBe(false); // case sensitive
    });
  });

  describe('sanitizeHTML', () => {
    it('should allow safe HTML tags', () => {
      const html = '<p>Hello <strong>World</strong></p>';

      const sanitized = sanitizeHTML(html);

      expect(sanitized).toContain('<p>');

      expect(sanitized).toContain('<strong>');
    });

    it('should remove dangerous script tags', () => {
      const html = '<p>Safe</p><script>alert("XSS")</script>';

      const sanitized = sanitizeHTML(html);

      expect(sanitized).not.toContain('<script>');

      expect(sanitized).toContain('<p>Safe</p>');
    });

    it('should remove dangerous event handlers', () => {
      const html = '<div onclick="alert(\'XSS\')">Click me</div>';

      const sanitized = sanitizeHTML(html);

      expect(sanitized).not.toContain('onclick');
    });

    it('should preserve allowed attributes', () => {
      const html = '<a href="https://example.com" class="link">Link</a>';

      const sanitized = sanitizeHTML(html);

      expect(sanitized).toContain('href=');

      expect(sanitized).toContain('class=');
    });
  });

  describe('getFileExtension', () => {
    it('should extract file extension with dot', () => {
      expect(getFileExtension('document.pdf')).toBe('.pdf');

      expect(getFileExtension('image.jpg')).toBe('.jpg');

      expect(getFileExtension('archive.tar.gz')).toBe('.gz');
    });

    it('should handle files without extension', () => {
      expect(getFileExtension('README')).toBe('');

      expect(getFileExtension('nodots')).toBe('');
    });

    it('should convert extension to lowercase', () => {
      expect(getFileExtension('Document.PDF')).toBe('.pdf');

      expect(getFileExtension('Image.JPG')).toBe('.jpg');
    });
  });

  describe('getExtensionFromMimeType', () => {
    it('derives the extension from common image MIME types', () => {
      expect(getExtensionFromMimeType('image/png')).toBe('png');
      expect(getExtensionFromMimeType('image/jpeg')).toBe('jpg');
      expect(getExtensionFromMimeType('image/svg+xml')).toBe('svg');
      expect(getExtensionFromMimeType('image/webp')).toBe('webp');
    });

    it('falls back to the MIME embedded in a data URL', () => {
      expect(getExtensionFromMimeType('', 'data:image/png;base64,abc')).toBe('png');
      expect(getExtensionFromMimeType(undefined, 'data:image/gif;base64,abc')).toBe('gif');
    });

    it('returns empty string when the type cannot be determined', () => {
      expect(getExtensionFromMimeType('')).toBe('');
      expect(getExtensionFromMimeType(null)).toBe('');
      expect(getExtensionFromMimeType('notamime')).toBe('');
    });
  });

  describe('ensureFileNameExtension', () => {
    it('appends an extension derived from the MIME type when missing', () => {
      expect(ensureFileNameExtension('Card 1 — Green Nature template (1)', 'image/png')).toBe(
        'Card 1 — Green Nature template (1).png'
      );
      expect(ensureFileNameExtension('photo', 'image/jpeg')).toBe('photo.jpg');
    });

    it('leaves a name that already has an extension unchanged', () => {
      expect(ensureFileNameExtension('gold-classic.png', 'image/png')).toBe('gold-classic.png');
      expect(ensureFileNameExtension('John W.pdf', 'application/pdf')).toBe('John W.pdf');
    });

    it('derives the extension from a data URL when type is absent', () => {
      expect(ensureFileNameExtension('noext', '', 'data:image/webp;base64,abc')).toBe('noext.webp');
    });

    it('falls back to a default name and returns the bare name when undeterminable', () => {
      expect(ensureFileNameExtension('', 'image/png')).toBe('document.png');
      expect(ensureFileNameExtension('mystery', '')).toBe('mystery');
    });
  });

  describe('sanitizeFileName', () => {
    it('should sanitize harmful characters', () => {
      const result = sanitizeFileName('file<>name?.pdf');

      expect(result).toBe('file__name_.pdf');
    });

    it('should truncate long filenames', () => {
      const longName = 'a'.repeat(100) + '.pdf';

      const result = sanitizeFileName(longName);

      expect(result.length).toBeLessThanOrEqual(50);

      expect(result).toContain('...');

      expect(result).toMatch(/\.pdf$/);
    });

    it('should handle null or undefined', () => {
      expect(sanitizeFileName(null)).toBe('document.pdf');

      expect(sanitizeFileName(undefined)).toBe('document.pdf');
    });

    it('should preserve valid characters', () => {
      expect(sanitizeFileName('valid-file_name 123.pdf')).toBe('valid-file_name 123.pdf');
    });
  });

  describe('normalizeFileType', () => {
    it('should normalize MIME types to extensions', () => {
      expect(normalizeFileType('application/pdf')).toBe('pdf');

      // image/jpeg is not in MIME_TYPES_MAP and therefore falls back to default PDF
      expect(normalizeFileType('image/jpeg')).toBe('pdf');

      expect(normalizeFileType('text/plain')).toBe('txt');
    });

    it('should return extension as-is if no slash', () => {
      expect(normalizeFileType('pdf')).toBe('pdf');

      expect(normalizeFileType('docx')).toBe('docx');
    });

    it('should return PDF as default for unknown types', () => {
      expect(normalizeFileType('unknown/type')).toBe(DOCUMENT_FILE_TYPES.PDF);

      expect(normalizeFileType('')).toBe(DOCUMENT_FILE_TYPES.PDF);

      expect(normalizeFileType(null)).toBe(DOCUMENT_FILE_TYPES.PDF);
    });

    it('should handle case insensitivity', () => {
      expect(normalizeFileType('APPLICATION/PDF')).toBe(MIME_TYPES_MAP['application/pdf']);
    });
  });

  describe('getConvertedFilename', () => {
    it('should generate converted filename with new extension', () => {
      const result = getConvertedFilename('document.docx', 'pdf');

      expect(result).toBe('document-converted.pdf');
    });

    it('should handle files without extension', () => {
      const result = getConvertedFilename('document', 'pdf');

      expect(result).toBe('document-converted.pdf');
    });

    it('should use default type when requiredType is not provided', () => {
      const result = getConvertedFilename('document.docx');

      expect(result).toMatch(/-converted\./);
    });

    it('should handle null filename', () => {
      const result = getConvertedFilename(null, 'pdf');

      expect(result).toBe('document-converted.pdf');
    });

    it('should handle xlsx extension', () => {
      const result = getConvertedFilename('my-report.xlsx', 'pdf');

      expect(result).toMatch(/converted\.pdf$/);
    });
  });

  describe('validateFile', () => {
    const createMockFile = (name, size, type) => ({
      name,

      size,

      type,
    });

    it('should pass validation for valid file', () => {
      const file = createMockFile('test.pdf', 1 * MB, 'application/pdf');

      const error = validateFile(file, {
        maxSizeMB: 5,

        allowedMimeTypes: ['application/pdf'],
      });

      expect(error).toBeNull();
    });

    it('should reject file exceeding size limit', () => {
      const file = createMockFile('large.pdf', 10 * MB, 'application/pdf');

      const error = validateFile(file, { maxSizeMB: 5 });

      expect(error).toContain('exceeds');

      expect(error).toContain('5MB');
    });

    it('should reject file with invalid MIME type', () => {
      const file = createMockFile('test.exe', 1 * MB, 'application/x-msdownload');

      const error = validateFile(file, {
        allowedMimeTypes: ['application/pdf', 'image/jpeg'],
      });

      expect(error).toContain('Invalid file type');
    });

    it('should validate by extension when MIME type is empty', () => {
      const file = createMockFile('test.pdf', 1 * MB, '');

      const error = validateFile(file, {
        acceptedExtensions: '.pdf,.docx',
      });

      expect(error).toBeNull();
    });

    it('should use default maxSize of 5MB when not specified', () => {
      const file = createMockFile('test.pdf', 6 * MB, 'application/pdf');

      const error = validateFile(file, {
        allowedMimeTypes: ['application/pdf'],
      });

      expect(error).toContain('5MB');
    });

    it('should handle multiple allowed MIME types', () => {
      const pdfFile = createMockFile('doc.pdf', 1 * MB, 'application/pdf');

      const jpgFile = createMockFile('img.jpg', 1 * MB, 'image/jpeg');

      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];

      expect(validateFile(pdfFile, { allowedMimeTypes: allowedTypes })).toBeNull();

      expect(validateFile(jpgFile, { allowedMimeTypes: allowedTypes })).toBeNull();
    });

    it('should handle extension validation case-insensitively', () => {
      const file = createMockFile('Test.PDF', 1 * MB, '');

      const error = validateFile(file, {
        acceptedExtensions: '.pdf,.docx',
      });

      expect(error).toBeNull();
    });
  });
});
