import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  validateEmail,
  validateRequired,
  validateSupportForm,
  suggestSupportCategory,
  validateAndFocusErrors,
  captureErrorContext,
  MAX_DESCRIPTION_LENGTH,
  SUPPORT_MOCK_DELAY_MS,
  DESCRIPTION_WARNING_THRESHOLD,
  AUTO_FOCUS_DELAY_MS,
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

  describe('Constants', () => {
    it('should export required constants with correct values', () => {
      expect(MAX_DESCRIPTION_LENGTH).toBe(1000);
      expect(SUPPORT_MOCK_DELAY_MS).toBe(1500);
      expect(DESCRIPTION_WARNING_THRESHOLD).toBe(0.9);
      expect(AUTO_FOCUS_DELAY_MS).toBe(100);
    });
  });

  describe('validateAndFocusErrors', () => {
    let mockSetFieldErrors;
    let mockShowToast;
    let focusSpy;

    beforeEach(() => {
      mockSetFieldErrors = vi.fn();
      mockShowToast = vi.fn();

      // Mock document.getElementById
      focusSpy = vi.fn();
      global.document = {
        getElementById: vi.fn(() => ({
          focus: focusSpy,
        })),
      };
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should return true for valid form data', () => {
      const validFormData = {
        username: 'John Doe',
        email: 'john@example.com',
        issueDescription: 'Test issue',
      };

      const result = validateAndFocusErrors(validFormData, mockSetFieldErrors, mockShowToast);

      expect(result).toBe(true);
      expect(mockSetFieldErrors).not.toHaveBeenCalled();
      expect(mockShowToast).not.toHaveBeenCalled();
    });

    it('should handle invalid username and focus the field', () => {
      const invalidFormData = {
        username: '',
        email: 'john@example.com',
        issueDescription: 'Test issue',
      };

      const result = validateAndFocusErrors(invalidFormData, mockSetFieldErrors, mockShowToast);

      expect(result).toBe(false);
      expect(mockShowToast).toHaveBeenCalledWith('Please enter your name');
      expect(mockSetFieldErrors).toHaveBeenCalledWith({ username: 'Please enter your name' });
      expect(global.document.getElementById).toHaveBeenCalledWith('username');
      expect(focusSpy).toHaveBeenCalled();
    });

    it('should handle invalid email and focus the field', () => {
      const invalidFormData = {
        username: 'John Doe',
        email: 'invalid-email',
        issueDescription: 'Test issue',
      };

      const result = validateAndFocusErrors(invalidFormData, mockSetFieldErrors, mockShowToast);

      expect(result).toBe(false);
      expect(mockShowToast).toHaveBeenCalledWith('Please enter a valid email address');
      expect(mockSetFieldErrors).toHaveBeenCalledWith({
        email: 'Please enter a valid email address',
      });
      expect(global.document.getElementById).toHaveBeenCalledWith('email');
      expect(focusSpy).toHaveBeenCalled();
    });

    it('should handle missing issue description and focus the field', () => {
      const invalidFormData = {
        username: 'John Doe',
        email: 'john@example.com',
        issueDescription: '',
      };

      const result = validateAndFocusErrors(invalidFormData, mockSetFieldErrors, mockShowToast);

      expect(result).toBe(false);
      expect(mockShowToast).toHaveBeenCalledWith('Please describe the issue');
      expect(mockSetFieldErrors).toHaveBeenCalledWith({
        issueDescription: 'Please describe the issue',
      });
      expect(global.document.getElementById).toHaveBeenCalledWith('issueDescription');
      expect(focusSpy).toHaveBeenCalled();
    });
  });

  describe('captureErrorContext', () => {
    beforeEach(() => {
      // Mock window and navigator
      global.window = {
        location: { href: 'http://localhost:3000/test' },
        innerWidth: 1920,
        innerHeight: 1080,
      };
      global.navigator = {
        userAgent: 'Mozilla/5.0 Test Browser',
      };
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should capture basic error information', () => {
      const error = new Error('Test error');
      const context = captureErrorContext(error);

      expect(context.message).toBe('Test error');
      expect(context.name).toBe('Error');
      expect(context.timestamp).toBeDefined();
      expect(context.stack).toBeDefined();
    });

    it('should handle error objects without stack traces', () => {
      const error = { message: 'Simple error' };
      const context = captureErrorContext(error);

      expect(context.message).toBe('Simple error');
      expect(context.stack).toBeNull();
    });

    it('should capture additional context', () => {
      const error = new Error('Test error');
      const additionalContext = {
        agentId: 'agent-123',
        conversationId: 'conv-456',
      };

      const context = captureErrorContext(error, additionalContext);

      expect(context.agentId).toBe('agent-123');
      expect(context.conversationId).toBe('conv-456');
      expect(context.message).toBe('Test error');
    });

    it('should handle string errors', () => {
      const context = captureErrorContext('String error message');

      expect(context.message).toBe('String error message');
      expect(context.timestamp).toBeDefined();
    });

    it('should handle null/undefined errors', () => {
      const context = captureErrorContext(null);

      expect(context.message).toBe('Unknown error');
      expect(context.timestamp).toBeDefined();
    });

    it('should capture browser information when available', () => {
      const error = new Error('Test error');
      const context = captureErrorContext(error);

      expect(context.userAgent).toBe('Mozilla/5.0 Test Browser');
      expect(context.url).toBe('http://localhost:3000/test');
      expect(context.viewport).toEqual({ width: 1920, height: 1080 });
    });

    it('should handle missing viewport dimensions gracefully', () => {
      global.window = {
        location: { href: 'http://localhost:3000/test' },
      };

      const error = new Error('Test error');
      const context = captureErrorContext(error);

      expect(context.viewport).toEqual({ width: 0, height: 0 });
    });
  });
});
