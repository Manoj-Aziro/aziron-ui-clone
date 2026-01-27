import { ThreadPrimitive } from '@assistant-ui/react';
import { ArrowDown } from 'lucide-react';

import { AssistantMessage } from './assistant-message';
import { UserMessage } from './user-message';

/**
 * Scroll-to-bottom button shown when user scrolls up.
 */
function ScrollToBottom() {
  return (
    <ThreadPrimitive.ScrollToBottom asChild>
      <button
        className="absolute bottom-4 right-4 z-10 rounded-full border border-border bg-background p-2 shadow-md hover:bg-muted transition-colors"
        aria-label="Scroll to bottom"
      >
        <ArrowDown className="h-4 w-4" />
      </button>
    </ThreadPrimitive.ScrollToBottom>
  );
}

/**
 * Custom Thread component using assistant-ui primitives.
 * Provides auto-scroll, message rendering, and scroll-to-bottom.
 *
 * @param {Object} props
 * @param {React.ReactNode} [props.empty] - Content to show when no messages
 * @param {React.ComponentType} [props.UserMessage] - Override user message component
 * @param {React.ComponentType} [props.AssistantMessage] - Override assistant message component
 */
export function Thread({
  empty,
  UserMessage: CustomUserMessage,
  AssistantMessage: CustomAssistantMessage,
}) {
  return (
    <ThreadPrimitive.Root className="flex h-full flex-col">
      <ThreadPrimitive.Viewport className="flex-1 overflow-y-auto">
        <ThreadPrimitive.Empty>
          {empty ?? (
            <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
              Send a message to start the conversation.
            </div>
          )}
        </ThreadPrimitive.Empty>
        <div className="flex flex-col gap-4 p-4">
          <ThreadPrimitive.Messages
            components={{
              UserMessage: CustomUserMessage ?? UserMessage,
              AssistantMessage: CustomAssistantMessage ?? AssistantMessage,
            }}
          />
        </div>
      </ThreadPrimitive.Viewport>
      <ScrollToBottom />
    </ThreadPrimitive.Root>
  );
}
