import { useState, useCallback, useRef, useEffect } from 'react';
import { toast } from 'sonner';

/**
 * Custom hook for clipboard operations with fallback support
 * @returns {Object} - { copyToClipboard, isCopied, error }
 */
export function useClipboard() {
  const [isCopied, setIsCopied] = useState(false);
  const [error, setError] = useState(null);
  const timeoutRef = useRef(null);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const copyToClipboard = useCallback(async (text, options = {}) => {
    const {
      showToast = true,
      successMessage = 'Copied to clipboard',
      errorMessage = 'Failed to copy',
    } = options;

    try {
      // Reset state
      setError(null);
      setIsCopied(false);

      // Try modern clipboard API first
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        const successful = document.execCommand('copy');
        textArea.remove();

        if (!successful) {
          throw new Error('Copy command was unsuccessful');
        }
      }

      setIsCopied(true);

      if (showToast) {
        toast.success(successMessage);
      }

      // Clear any existing timeout before scheduling a new one
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      // Reset copied state after 2 seconds
      timeoutRef.current = setTimeout(() => {
        setIsCopied(false);
        timeoutRef.current = null;
      }, 2000);

      return true;
    } catch (err) {
      console.error('Failed to copy text:', err);
      setError(err.message || 'Failed to copy');

      if (showToast) {
        toast.error(errorMessage);
      }

      return false;
    }
  }, []);

  return {
    copyToClipboard,
    isCopied,
    error,
  };
}
