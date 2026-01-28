import { describe, it, expect } from 'vitest';

import {
  validateEmail,
  validateRequired,
  validateSupportForm,
  suggestSupportCategory,
} from '../support-utils';

describe('Support Utilities', () => {
  describe('validateEmail', () => {
    it('should return true for valid email addresses', () => {
      expect(validateEmail('user@example.com')).toBe(true);
      expect(validateEmail('test.email@domain.org')).toBe(true);
      expect(validateEmail('  user@example.com  ')).toBe(true); // With whitespace
    });

    it('should return false for invalid email addresses', () => {
      expect(validateEmail('invalid')).toBe(false);
      expect(validateEmail('no@domain')).toBe(false);
      expect(validateEmail('@example.com')).toBe(false);
      expect(validateEmail('')).toBe(false);
    });

    it('should return false for null and undefined', () => {
      expect(validateEmail(null)).toBe(false);
      expect(validateEmail(undefined)).toBe(false);
    });

    it('should return false for non-string types', () => {
      expect(validateEmail(123)).toBe(false);
      expect(validateEmail({})).toBe(false);
      expect(validateEmail([])).toBe(false);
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

  describe('suggestSupportCategory', () => {
    it('should return "upload_issue" for upload-related errors', () => {
      expect(suggestSupportCategory('Failed to upload file')).toBe('upload_issue');
      expect(suggestSupportCategory('File upload error')).toBe('upload_issue');
      expect(suggestSupportCategory('Error uploading document')).toBe('upload_issue');
    });

    it('should return "preview_problem" for preview-related errors', () => {
      expect(suggestSupportCategory('Cannot preview document')).toBe('preview_problem');
      expect(suggestSupportCategory('Preview failed')).toBe('preview_problem');
      expect(suggestSupportCategory('Error viewing file')).toBe('preview_problem');
    });

    it('should return "conversion_failed" for conversion-related errors', () => {
      expect(suggestSupportCategory('Document conversion failed')).toBe('conversion_failed');
      expect(suggestSupportCategory('Failed to convert file')).toBe('conversion_failed');
      expect(suggestSupportCategory('Conversion error')).toBe('conversion_failed');
    });

    it('should return "performance" for performance-related errors', () => {
      expect(suggestSupportCategory('Application is slow')).toBe('performance');
      expect(suggestSupportCategory('Performance issue detected')).toBe('performance');
      expect(suggestSupportCategory('Request timeout')).toBe('performance');
      expect(suggestSupportCategory('Application hang detected')).toBe('performance');
      expect(suggestSupportCategory('UI freeze')).toBe('performance');
    });

    it('should return "agent_error" as default for generic errors', () => {
      expect(suggestSupportCategory('Something went wrong')).toBe('agent_error');
      expect(suggestSupportCategory('Unknown error')).toBe('agent_error');
      expect(suggestSupportCategory('Error occurred')).toBe('agent_error');
    });

    it('should return "agent_error" for null or undefined', () => {
      expect(suggestSupportCategory(null)).toBe('agent_error');
      expect(suggestSupportCategory(undefined)).toBe('agent_error');
      expect(suggestSupportCategory('')).toBe('agent_error');
    });

    it('should return "agent_error" for non-string input', () => {
      expect(suggestSupportCategory(123)).toBe('agent_error');
      expect(suggestSupportCategory({})).toBe('agent_error');
      expect(suggestSupportCategory([])).toBe('agent_error');
    });

    it('should be case-insensitive', () => {
      expect(suggestSupportCategory('UPLOAD ERROR')).toBe('upload_issue');
      expect(suggestSupportCategory('Preview Failed')).toBe('preview_problem');
      expect(suggestSupportCategory('CONVERSION ERROR')).toBe('conversion_failed');
    });

    it('should handle multiple keywords and choose most specific match', () => {
      // Conversion is checked before upload, so it takes priority
      expect(suggestSupportCategory('File upload failed during conversion')).toBe(
        'conversion_failed'
      );
      // Preview is checked before timeout, so it takes priority
      expect(suggestSupportCategory('Preview timeout error')).toBe('preview_problem');
    });
  });
});
