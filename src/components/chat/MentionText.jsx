import PropTypes from 'prop-types';
import { Bot, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

const getMentionBadgeClasses = (type) =>
  type === 'skill'
    ? 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-300'
    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300';

function MentionBadge({ displayLabel, label, type = 'agent' }) {
  const Icon = type === 'skill' ? Wrench : Bot;
  const resolvedLabel = displayLabel || label.replace(/^[/$]/, '');

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 mx-px rounded-full border text-xs font-medium align-baseline',
        getMentionBadgeClasses(type)
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {resolvedLabel}
    </span>
  );
}

MentionBadge.propTypes = {
  displayLabel: PropTypes.string,
  label: PropTypes.string.isRequired,
  type: PropTypes.oneOf(['agent', 'skill']),
};

/**
 * MentionText - Component that parses text and renders mentions with styling
 * Looks for patterns like /VARIABLE and {{VARIABLE}} and displays them with consistent styling
 * Also renders @user@email.com user-mention patterns as chips.
 * Only highlights vault mentions that exist in the vaultKeys array
 */
export function MentionText({
  text,
  trigger = '/',
  className,
  vaultKeys = [],
  badgeMentions = [],
}) {
  if (!text) return null;

  // Escape trigger for use in RegExp
  const escapedTrigger = escapeRegExp(trigger);
  const normalizedBadgeMentions = badgeMentions
    .map((mention) => {
      const label = typeof mention?.label === 'string' ? mention.label.trim() : '';
      const displayLabel =
        typeof mention?.displayLabel === 'string' ? mention.displayLabel.trim() : '';
      const type = mention?.type === 'skill' ? 'skill' : 'agent';
      return label ? { displayLabel, label, type } : null;
    })
    .filter(Boolean);
  const badgeMentionMap = new Map(
    normalizedBadgeMentions.map((mention) => [mention.label, mention])
  );
  const badgeMentionPattern = normalizedBadgeMentions
    .map((mention) => mention.label)
    .sort((left, right) => right.length - left.length)
    .map(escapeRegExp)
    .join('|');

  // Match either a brace-style mention {{VARIABLE}}, trigger-style /VARIABLE,
  // or a user mention @local@domain.tld
  const bracePattern = String.raw`\{\{[A-Z_][A-Z0-9_]*\}\}`;
  const triggerPattern = `${escapedTrigger}[A-Z_][A-Z0-9_]{1,}`;
  const userMentionPattern = String.raw`@[\w.+%-]+@[\w.-]+\.[a-zA-Z]{2,}`;
  const tokenPatterns = [bracePattern, triggerPattern, userMentionPattern];
  if (badgeMentionPattern) {
    tokenPatterns.unshift(badgeMentionPattern);
  }
  const mentionPattern = new RegExp(`(${tokenPatterns.join('|')})`, 'g');

  const parts = text.split(mentionPattern);
  const missingBadgeMentions = normalizedBadgeMentions.filter(
    (mention, index, mentions) =>
      !text.includes(mention.label) &&
      mentions.findIndex(
        (candidate) =>
          candidate.type === mention.type &&
          (candidate.displayLabel || candidate.label.replace(/^[/$]/, '')) ===
            (mention.displayLabel || mention.label.replace(/^[/$]/, ''))
      ) === index
  );

  // Create a Set of valid vault keys for O(1) lookup
  const validKeys = new Set(vaultKeys);

  // Regex to identify a parsed user-mention part
  const userMentionRe = /^@[\w.+%-]+@[\w.-]+\.[a-zA-Z]{2,}$/;

  return (
    <span className={cn('whitespace-pre-wrap break-words overflow-wrap-anywhere', className)}>
      {missingBadgeMentions.map((mention) => (
        <MentionBadge
          key={`${mention.type}:${mention.displayLabel || mention.label}`}
          displayLabel={mention.displayLabel}
          label={mention.label}
          type={mention.type}
        />
      ))}
      {missingBadgeMentions.length > 0 ? <span> </span> : null}
      {parts.map((part, index) => {
        if (!part) {
          return null;
        }

        if (badgeMentionMap.has(part)) {
          const badgeMention = badgeMentionMap.get(part);
          return (
            <MentionBadge
              key={index}
              displayLabel={badgeMention.displayLabel}
              label={badgeMention.label}
              type={badgeMention.type}
            />
          );
        }

        // Handle user mentions: @email@domain.tld
        if (userMentionRe.test(part)) {
          return (
            <span
              key={index}
              className="inline-flex items-center px-1.5 py-0.5 mx-px rounded-full border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 text-xs font-medium"
            >
              {part}
            </span>
          );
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
  badgeMentions: PropTypes.arrayOf(
    PropTypes.shape({
      displayLabel: PropTypes.string,
      label: PropTypes.string.isRequired,
      type: PropTypes.oneOf(['agent', 'skill']),
    })
  ),
};

export default MentionText;
