import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSlashCommand } from '../useSlashCommand';

describe('useSlashCommand', () => {
  let textareaRef;
  let mockOnInsert;

  beforeEach(() => {
    // Create mock textarea element
    textareaRef = {
      current: document.createElement('textarea'),
    };
    document.body.appendChild(textareaRef.current);
    mockOnInsert = vi.fn();
  });

  afterEach(() => {
    if (textareaRef.current) {
      document.body.removeChild(textareaRef.current);
    }
    vi.clearAllMocks();
  });

  describe('Slash Detection', () => {
    it('should open autocomplete when "/" is typed at the start', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/', 1);
      });

      expect(result.current.isOpen).toBe(true);
      expect(result.current.searchTerm).toBe('');
    });

    it('should open autocomplete when "/" is typed after a space', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('hello /', 7);
      });

      expect(result.current.isOpen).toBe(true);
      expect(result.current.searchTerm).toBe('');
    });

    it('should open autocomplete when "/" is typed after a newline', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('hello\n/', 7);
      });

      expect(result.current.isOpen).toBe(true);
      expect(result.current.searchTerm).toBe('');
    });

    it('should NOT open autocomplete when "/" is in the middle of a word', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('hello/world', 6);
      });

      expect(result.current.isOpen).toBe(false);
    });

    it('should update search term as user types after "/"', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/test', 5);
      });

      expect(result.current.isOpen).toBe(true);
      expect(result.current.searchTerm).toBe('test');
    });

    it('should close autocomplete when space is typed after "/"', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/test', 5);
      });

      expect(result.current.isOpen).toBe(true);

      act(() => {
        result.current.handleInputChange('/test ', 6);
      });

      expect(result.current.isOpen).toBe(false);
    });

    it('should close autocomplete when newline is typed after "/"', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/test', 5);
      });

      expect(result.current.isOpen).toBe(true);

      act(() => {
        result.current.handleInputChange('/test\n', 6);
      });

      expect(result.current.isOpen).toBe(false);
    });
  });

  describe('Variable Selection', () => {
    it('should insert variable with {{}} wrapper and close autocomplete', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/api', 4);
      });

      const mockVariable = { key: 'API_KEY', value: 'secret123' };
      const currentText = '/api';

      act(() => {
        result.current.handleSelect(mockVariable, currentText);
      });

      expect(mockOnInsert).toHaveBeenCalledWith('{{API_KEY}}', 11);
      expect(result.current.isOpen).toBe(false);
    });

    it('should replace search term with variable in the middle of text', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('Use /api for auth', 8);
      });

      const mockVariable = { key: 'API_KEY', value: 'secret123' };
      const currentText = 'Use /api for auth';

      act(() => {
        result.current.handleSelect(mockVariable, currentText);
      });

      expect(mockOnInsert).toHaveBeenCalledWith('Use {{API_KEY}} for auth', 15);
    });

    it('should handle variable selection at the end of text', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('Set key to /sec', 15);
      });

      const mockVariable = { key: 'SECRET', value: 'hidden' };
      const currentText = 'Set key to /sec';

      act(() => {
        result.current.handleSelect(mockVariable, currentText);
      });

      expect(mockOnInsert).toHaveBeenCalledWith('Set key to {{SECRET}}', 21);
    });

    it('should calculate correct cursor position after insertion', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/db', 3);
      });

      const mockVariable = { key: 'DATABASE_URL', value: 'postgres://...' };
      const currentText = '/db';

      act(() => {
        result.current.handleSelect(mockVariable, currentText);
      });

      // Cursor should be after {{DATABASE_URL}}
      expect(mockOnInsert).toHaveBeenCalledWith('{{DATABASE_URL}}', 16);
    });
  });

  describe('Manual Close', () => {
    it('should close autocomplete when handleClose is called', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/test', 5);
      });

      expect(result.current.isOpen).toBe(true);

      act(() => {
        result.current.handleClose();
      });

      expect(result.current.isOpen).toBe(false);
      expect(result.current.searchTerm).toBe('');
    });
  });

  describe('Position Calculation', () => {
    it('should calculate autocomplete position relative to textarea', () => {
      // Mock getBoundingClientRect
      textareaRef.current.getBoundingClientRect = vi.fn(() => ({
        top: 100,
        left: 50,
        bottom: 150,
        right: 250,
      }));

      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('/', 1);
      });

      expect(result.current.autocompletePosition).toBeDefined();
      expect(result.current.autocompletePosition.left).toBe(50);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty text', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('', 0);
      });

      expect(result.current.isOpen).toBe(false);
    });

    it('should handle multiple "/" in text', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      // Should use the last "/" before cursor
      act(() => {
        result.current.handleInputChange('/old /new', 9);
      });

      expect(result.current.isOpen).toBe(true);
      expect(result.current.searchTerm).toBe('new');
    });

    it('should handle cursor before "/"', () => {
      const { result } = renderHook(() => useSlashCommand({ textareaRef, onInsert: mockOnInsert }));

      act(() => {
        result.current.handleInputChange('hello /test', 6); // cursor at "o "
      });

      expect(result.current.isOpen).toBe(false);
    });
  });
});
