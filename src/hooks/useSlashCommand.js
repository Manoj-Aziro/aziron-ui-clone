import { useState, useCallback, useRef, useEffect } from 'react';

/**
 * useSlashCommand - Hook for managing slash command autocomplete state
 * Detects "/" trigger, manages autocomplete visibility, handles selection
 */
export function useSlashCommand({ textareaRef, onInsert }) {
  const [isOpen, setIsOpen] = useState(false);
  const [slashPosition, setSlashPosition] = useState(-1);
  const [searchTerm, setSearchTerm] = useState('');
  const [autocompletePosition, setAutocompletePosition] = useState(null);
  const ignoreNextChange = useRef(false);

  /**
   * Detect "/" character and calculate search term
   */
  const detectSlashCommand = useCallback((text, cursorPosition) => {
    if (ignoreNextChange.current) {
      ignoreNextChange.current = false;
      return { found: false };
    }

    // Find the last "/" before cursor
    const textBeforeCursor = text.substring(0, cursorPosition);
    const lastSlashIndex = textBeforeCursor.lastIndexOf('/');

    if (lastSlashIndex === -1) {
      return { found: false };
    }

    // Check if there's a space before the "/" or if it's at the start
    const charBeforeSlash = lastSlashIndex > 0 ? text[lastSlashIndex - 1] : ' ';
    const isValidTrigger =
      charBeforeSlash === ' ' || charBeforeSlash === '\n' || lastSlashIndex === 0;

    if (!isValidTrigger) {
      return { found: false };
    }

    // Extract search term (text between "/" and cursor)
    const textAfterSlash = text.substring(lastSlashIndex + 1, cursorPosition);

    // Close if there's a space after the slash (command completed)
    if (textAfterSlash.includes(' ') || textAfterSlash.includes('\n')) {
      return { found: false };
    }

    return {
      found: true,
      slashIndex: lastSlashIndex,
      searchTerm: textAfterSlash,
    };
  }, []);

  /**
   * Calculate autocomplete position relative to textarea
   */
  const calculatePosition = useCallback(() => {
    if (!textareaRef?.current) return null;

    const textarea = textareaRef.current;
    const rect = textarea.getBoundingClientRect();

    // Position above the textarea
    return {
      bottom: window.innerHeight - rect.top + 8, // 8px gap
      left: rect.left,
    };
  }, [textareaRef]);

  /**
   * Handle text input change
   */
  const handleInputChange = useCallback(
    (text, cursorPosition) => {
      const detection = detectSlashCommand(text, cursorPosition);

      if (detection.found) {
        setIsOpen(true);
        setSlashPosition(detection.slashIndex);
        setSearchTerm(detection.searchTerm);
        setAutocompletePosition(calculatePosition());
      } else {
        setIsOpen(false);
        setSlashPosition(-1);
        setSearchTerm('');
      }
    },
    [detectSlashCommand, calculatePosition]
  );

  /**
   * Handle variable selection
   */
  const handleSelect = useCallback(
    (variable, currentText) => {
      if (slashPosition === -1 || !textareaRef?.current) return currentText;

      // Replace "/" and search term with the variable key wrapped in {{}}
      const before = currentText.substring(0, slashPosition);
      const after = currentText.substring(slashPosition + 1 + searchTerm.length);
      const newText = `${before}{{${variable.key}}}${after}`;

      // Calculate new cursor position (after the inserted variable)
      const newCursorPosition = before.length + `{{${variable.key}}}`.length;

      // Close autocomplete
      setIsOpen(false);
      setSlashPosition(-1);
      setSearchTerm('');

      // Use the callback to update parent and focus
      ignoreNextChange.current = true;
      if (onInsert) {
        onInsert(newText, newCursorPosition);
      }

      return newText;
    },
    [slashPosition, searchTerm, textareaRef, onInsert]
  );

  /**
   * Close autocomplete
   */
  const handleClose = useCallback(() => {
    setIsOpen(false);
    setSlashPosition(-1);
    setSearchTerm('');
  }, []);

  // Update position on window resize
  useEffect(() => {
    if (!isOpen) return;

    const handleResize = () => {
      setAutocompletePosition(calculatePosition());
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isOpen, calculatePosition]);

  return {
    isOpen,
    searchTerm,
    autocompletePosition,
    handleInputChange,
    handleSelect,
    handleClose,
  };
}

export default useSlashCommand;
