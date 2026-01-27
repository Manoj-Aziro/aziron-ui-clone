import { Streamdown } from 'streamdown';

import { cn } from '@/lib/utils';

import { messagePropType } from './prop-types';

// Constants
const MESSAGE_ROLE = { USER: 'user', ASSISTANT: 'assistant' };

/**
 * Renders a user message bubble.
 */
const UserMessage = ({ content }) => (
  <div className="flex justify-end">
    <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
      <div className="break-anywhere whitespace-pre-line">{content}</div>
    </div>
  </div>
);

/**
 * Renders an error message.
 */
const ErrorMessage = ({ content }) => (
  <div className="rounded-lg bg-destructive/10 px-4 py-2 text-destructive">
    <span>{content}</span>
  </div>
);

/**
 * Renders a markdown message using Streamdown.
 */
const MarkdownMessage = ({ content }) => (
  <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
    <Streamdown className="prose max-w-none text-sm dark:prose-invert">
      {content}
    </Streamdown>
  </div>
);

function ChatMessage({ message }) {
  const isUser = message.role === MESSAGE_ROLE.USER;

  if (isUser) {
    return <UserMessage content={message.content} />;
  }

  const wrapperClass = cn(
    'text-sm max-w-[85%] overflow-hidden',
    message.error && 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive',
    !message.error && 'text-foreground'
  );

  return (
    <div className="flex justify-start">
      <div className={wrapperClass}>
        {message.error ? (
          <ErrorMessage content={message.content} />
        ) : (
          <MarkdownMessage content={message.content} />
        )}
      </div>
    </div>
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

export default ChatMessage;
