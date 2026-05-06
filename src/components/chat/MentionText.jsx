import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

/**
 * MentionText - Component that parses text and renders mentions with styling
 * Looks for patterns like /VARIABLE and {{VARIABLE}} and displays them with consistent styling
 * Only highlights mentions that exist in the vaultKeys array
 */
export function MentionText({ text, trigger = '/', className, vaultKeys = [] }) {
  if (!text) return null;

  // Escape trigger for use in RegExp
  const escapedTrigger = trigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Match either a brace-style mention {{VARIABLE}} or trigger-style /VARIABLE
  const bracePattern = '\\{\\{[A-Z_][A-Z0-9_]*\\}\\}';
  const triggerPattern = `${escapedTrigger}[A-Z_][A-Z0-9_]{1,}`;
  const mentionPattern = new RegExp(`(${bracePattern}|${triggerPattern})`, 'g');

  const parts = text.split(mentionPattern);

  // Create a Set of valid vault keys for O(1) lookup
  const validKeys = new Set(vaultKeys);

  return (
    <span className={cn('whitespace-pre-wrap break-words overflow-wrap-anywhere', className)}>
      {parts.map((part, index) => {
        if (!part) {
          return null;
        }

        // Handle brace-style mentions: {{VARIABLE}}
        if (part.startsWith('{{') && part.endsWith('}}')) {
          const varName = part.slice(2, -2);
          const isValid = vaultKeys.length === 0 || validKeys.has(varName);

          if (isValid) {
            return (
              <span
                key={index}
                className="inline-flex items-center px-1.5 py-0.5 mx-px rounded-full border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-medium"
              >
                {part}
              </span>
            );
          }
        }

        // Handle trigger-style mentions: /VARIABLE (or other trigger)
        if (part.startsWith(trigger) && part.length > trigger.length) {
          const varName = part.slice(trigger.length);
          const isValid = vaultKeys.length === 0 || validKeys.has(varName);

          if (isValid) {
            return (
              <span
                key={index}
                className="inline-flex items-center px-1.5 py-0.5 mx-px rounded-full border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-medium"
              >
                {part}
              </span>
            );
          }
        }

        return (
          <span key={index} className="break-words">
            {part}
          </span>
        );
      })}
    </span>
  );
}

MentionText.propTypes = {
  text: PropTypes.string,
  trigger: PropTypes.string,
  className: PropTypes.string,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
};

export default MentionText;
