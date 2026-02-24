import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

/**
 * MentionText - Component that parses text and renders mentions with styling
 * Looks for patterns like /variable and displays them with consistent styling
 */
export function MentionText({ text, trigger = '/', className }) {
  if (!text) return null;

  // Parse text to find mentions (e.g., /variable)
  // Matches: trigger character followed by alphanumeric characters, underscores, or hyphens
  const mentionPattern = new RegExp(`(${trigger}[a-zA-Z0-9_-]+)`, 'g');
  const parts = text.split(mentionPattern);

  return (
    <span className={cn('whitespace-pre-wrap', className)}>
      {parts.map((part, index) => {
        // Check if this part is a mention
        if (part.startsWith(trigger) && part.length > 1) {
          return (
            <span
              key={index}
              className="px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium"
            >
              {part}
            </span>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </span>
  );
}

MentionText.propTypes = {
  text: PropTypes.string,
  trigger: PropTypes.string,
  className: PropTypes.string,
};

export default MentionText;
