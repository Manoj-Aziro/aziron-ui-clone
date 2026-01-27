import { MessagePrimitive, useMessagePartText } from '@assistant-ui/react';
import { Streamdown } from 'streamdown';

/**
 * Text part rendered with Streamdown markdown.
 */
function StreamdownText() {
  const text = useMessagePartText();
  return (
    <Streamdown className="prose max-w-none text-sm dark:prose-invert">
      {text}
    </Streamdown>
  );
}

/**
 * Assistant message component with Streamdown markdown rendering.
 * Matches the existing styling from chat-message.jsx.
 */
export function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="flex justify-start w-full">
      <div className="max-w-[85%] text-sm text-foreground">
        <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
          <MessagePrimitive.Content
            components={{ Text: StreamdownText }}
          />
        </div>
      </div>
    </MessagePrimitive.Root>
  );
}
