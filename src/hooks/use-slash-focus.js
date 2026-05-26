import { useEffect } from 'react';

/**
 * Listens for the "/" key on the document and focuses the element pointed to
 * by `ref`, unless the user is already typing inside an editable field
 * (input, textarea, select, contentEditable) or inside a dialog.
 *
 * Designed to be reusable across any page that needs a global "/" search
 * shortcut (e.g. Marketplace, Agents, Flows).
 *
 * @param {React.RefObject<HTMLElement>} ref - Ref of the element to focus.
 *
 * @example
 * const inputRef = useRef(null);
 * useSlashFocus(inputRef);
 * // <input ref={inputRef} ... />
 */
export function useSlashFocus(ref) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== '/') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target;
      const tag = target?.tagName;

      const isEditable =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;

      if (isEditable) return;

      // Prevent the browser default (Quick Find bar, accidental scroll) for
      // every non-editable "/" press, regardless of whether we end up focusing.
      event.preventDefault();

      const isInsideDialog = Boolean(
        typeof target?.closest === 'function' && target.closest('[role="dialog"]')
      );

      if (isInsideDialog) return;

      ref.current?.focus();
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [ref]);
}
