import { ComposerPrimitive } from '@assistant-ui/react';
import { Send } from 'lucide-react';

import { Button } from '@/components/ui/button';

/**
 * Custom Composer component with assistant-ui primitives.
 * Supports extra children (e.g., model/database/tool selectors).
 *
 * @param {Object} props
 * @param {string} [props.placeholder] - Input placeholder text
 * @param {React.ReactNode} [props.children] - Extra elements rendered below the input (selectors, etc.)
 */
export function Composer({ placeholder = 'Type a message…', children }) {
  return (
    <ComposerPrimitive.Root className="flex flex-col gap-2 border-t border-border bg-background p-4">
      <div className="flex items-end gap-2">
        <ComposerPrimitive.Input
          autoFocus
          placeholder={placeholder}
          rows={1}
          className="flex-1 resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <ComposerPrimitive.Send asChild>
          <Button size="icon" className="shrink-0">
            <Send className="h-4 w-4" />
            <span className="sr-only">Send</span>
          </Button>
        </ComposerPrimitive.Send>
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </ComposerPrimitive.Root>
  );
}
