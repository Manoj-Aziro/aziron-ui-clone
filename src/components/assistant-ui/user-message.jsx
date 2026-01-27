import { MessagePrimitive, useMessagePartText } from '@assistant-ui/react';

/**
 * Plain text part for user messages.
 */
function UserText() {
  const text = useMessagePartText();
  return <div className="break-anywhere whitespace-pre-line">{text}</div>;
}

/**
 * User message component matching existing styling.
 */
export function UserMessage() {
  return (
    <MessagePrimitive.Root className="flex justify-end w-full">
      <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
        <MessagePrimitive.Content components={{ Text: UserText }} />
      </div>
    </MessagePrimitive.Root>
  );
}
