import { describe, it, expect } from 'vitest';

import {
  formatStatus,
  isAbortError,
  sanitizeHTML,
  getFileExtension,
  sanitizeFileName,
  normalizeFileType,
  getConvertedFilename,
  validateFile,
  EMAIL_REGEX,
  validateEmail,
  validateRequired,
  validateSupportForm,
} from './index';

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

      expect(normalizeFileType('image/jpeg')).toBe('jpeg');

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

  describe('Email Validation', () => {
    describe('EMAIL_REGEX', () => {
      it('should match valid email addresses', () => {
        expect(EMAIL_REGEX.test('user@example.com')).toBe(true);
        expect(EMAIL_REGEX.test('test.user@example.co.uk')).toBe(true);
        expect(EMAIL_REGEX.test('user+tag@example.com')).toBe(true);
      });

      it('should not match invalid email addresses', () => {
        expect(EMAIL_REGEX.test('invalid')).toBe(false);
        expect(EMAIL_REGEX.test('no@domain')).toBe(false);
        expect(EMAIL_REGEX.test('@example.com')).toBe(false);
        expect(EMAIL_REGEX.test('user@')).toBe(false);
        expect(EMAIL_REGEX.test('user @example.com')).toBe(false);
      });
    });

    describe('validateEmail', () => {
      it('should validate correct email addresses', () => {
        expect(validateEmail('user@example.com')).toBe(true);
        expect(validateEmail('test.email@domain.org')).toBe(true);
        expect(validateEmail('  user@example.com  ')).toBe(true); // With whitespace
      });

      it('should reject invalid email addresses', () => {
        expect(validateEmail('invalid')).toBe(false);
        expect(validateEmail('no@domain')).toBe(false);
        expect(validateEmail('@example.com')).toBe(false);
        expect(validateEmail('')).toBe(false);
      });

      it('should handle null and undefined', () => {
        expect(validateEmail(null)).toBe(false);
        expect(validateEmail(undefined)).toBe(false);
      });

      it('should handle non-string types', () => {
        expect(validateEmail(123)).toBe(false);
        expect(validateEmail({})).toBe(false);
        expect(validateEmail([])).toBe(false);
      });
    });
  });

  describe('validateRequired', () => {
    it('should return true for non-empty strings', () => {
      expect(validateRequired('text')).toBe(true);
      expect(validateRequired('  text  ')).toBe(true); // With whitespace
    });

    it('should return false for empty strings', () => {
      expect(validateRequired('')).toBe(false);
      expect(validateRequired('   ')).toBe(false); // Only whitespace
    });

    it('should return false for null and undefined', () => {
      expect(validateRequired(null)).toBe(false);
      expect(validateRequired(undefined)).toBe(false);
    });

    it('should return false for non-string types', () => {
      expect(validateRequired(123)).toBe(false);
      expect(validateRequired({})).toBe(false);
      expect(validateRequired([])).toBe(false);
    });
  });

  describe('validateSupportForm', () => {
    const validFormData = {
      username: 'John Doe',
      email: 'john@example.com',
      issueDescription: 'Test issue description',
    };

    it('should validate complete and correct form data', () => {
      const result = validateSupportForm(validFormData);
      expect(result).toEqual({ isValid: true });
    });

    it('should reject form with missing username', () => {
      const result = validateSupportForm({ ...validFormData, username: '' });
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please enter your name');
    });

    it('should reject form with whitespace-only username', () => {
      const result = validateSupportForm({ ...validFormData, username: '   ' });
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please enter your name');
    });

    it('should reject form with missing email', () => {
      const result = validateSupportForm({ ...validFormData, email: '' });
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please enter your email');
    });

    it('should reject form with invalid email format', () => {
      const result = validateSupportForm({ ...validFormData, email: 'invalid-email' });
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please enter a valid email address');
    });

    it('should reject form with missing issue description', () => {
      const result = validateSupportForm({ ...validFormData, issueDescription: '' });
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please describe the issue');
    });

    it('should handle null or undefined formData gracefully', () => {
      const result1 = validateSupportForm(null);
      expect(result1.isValid).toBe(false);

      const result2 = validateSupportForm(undefined);
      expect(result2.isValid).toBe(false);

      const result3 = validateSupportForm({});
      expect(result3.isValid).toBe(false);
    });

    it('should validate form with trimmed whitespace in fields', () => {
      const formWithWhitespace = {
        username: '  John Doe  ',
        email: '  john@example.com  ',
        issueDescription: '  Test issue  ',
      };
      const result = validateSupportForm(formWithWhitespace);
      expect(result).toEqual({ isValid: true });
    });
  });
});
