import { MessagePrimitive, useMessage, useMessagePartText } from '@assistant-ui/react';

import FileMessageBubble from '@/components/chat/FileMessageBubble';
import { useAgentChat } from './agent-chat-context';

function UserText() {
  const text = useMessagePartText();
  return <div className="break-anywhere whitespace-pre-line">{text}</div>;
}

/**
 * Agent sidebar user message that handles file attachments
 * via the AgentChatContext for preview callbacks.
 */
export function AgentUserMessage() {
  const message = useMessage();
  const { onFilePreview } = useAgentChat() ?? {};
  const fileAttachments = message?.metadata?.custom?.fileAttachments;
  const hasFiles = Array.isArray(fileAttachments) && fileAttachments.length > 0;

  return (
    <MessagePrimitive.Root className="flex justify-end w-full">
      <div className={`max-w-[85%] text-sm ${hasFiles ? 'rounded-lg bg-muted p-3 text-foreground' : 'rounded-lg bg-primary px-4 py-2 text-primary-foreground'}`}>
        {hasFiles ? (
          <div className="flex flex-col gap-2">
            {fileAttachments.map((fileAttachment, index) => (
              <FileMessageBubble
                key={`file-${index}`}
                fileAttachment={fileAttachment}
                onClick={() => onFilePreview?.(fileAttachment)}
              />
            ))}
            <MessagePrimitive.If hasContent>
              <MessagePrimitive.Content components={{ Text: UserText }} />
            </MessagePrimitive.If>
          </div>
        ) : (
          <MessagePrimitive.Content components={{ Text: UserText }} />
        )}
      </div>
    </MessagePrimitive.Root>
  );
}
