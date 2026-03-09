import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

/**
 * MentionText - Component that parses text and renders mentions with styling
 * Looks for patterns like /VARIABLE and displays them with consistent styling
 * Only highlights mentions that exist in the vaultKeys array
 */
export function MentionText({ text, trigger = '/', className, vaultKeys = [] }) {
  if (!text) return null;

  // Parse text to find mentions (e.g., /VARIABLE)
  // Only matches: trigger + uppercase letters/digits/underscores (min 2 chars total)
  const mentionPattern = new RegExp(`(${trigger}[A-Z_][A-Z0-9_]{1,})`, 'g');
  const parts = text.split(mentionPattern);

  // Create a Set of valid vault keys for O(1) lookup
  const validKeys = new Set(vaultKeys);

  return (
    <span className={cn('whitespace-pre-wrap break-words overflow-wrap-anywhere', className)}>
      {parts.map((part, index) => {
        // Check if this part is a mention
        if (part.startsWith(trigger) && part.length > 1) {
          const varName = part.slice(trigger.length);
          // Only highlight if it's a valid vault key or if no vault keys provided (show all)
          const isValid = vaultKeys.length === 0 || validKeys.has(varName);

          if (isValid) {
            return (
              <span
                key={index}
                className="px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium"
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
