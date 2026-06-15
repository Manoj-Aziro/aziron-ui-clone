import { useState } from 'react';
import PropTypes from 'prop-types';

import { Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { enhancePrompt } from '@/services/promptEnhancementService';

/**
 * Reusable "enhance prompt" button for any chat composer.
 *
 * It is intentionally chat-agnostic: the host supplies how to read the current
 * draft (`getValue`), what to do with the result (`onEnhanced`), and which
 * metadata to send (`getMetadata`). This keeps payload building plug-and-play —
 * each chat composes only the metadata it wants (see lib/promptEnhancement).
 */
export function PromptEnhanceButton({
  getValue,
  onEnhanced,
  getMetadata,
  disabled = false,
  label = 'Enhance prompt',
  className,
}) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    const draft = (getValue?.() || '').trim();
    if (!draft || loading) {
      return;
    }

    setLoading(true);
    try {
      const metadata = getMetadata ? getMetadata() : {};
      const enhanced = await enhancePrompt({ prompt: draft, metadata });
      if (enhanced && enhanced !== draft) {
        onEnhanced(enhanced);
      } else {
        toast.message(label, { description: 'No changes suggested.' });
      }
    } catch (error) {
      toast.error(error?.message || 'Could not enhance the prompt. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isDisabled = disabled || loading;

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClick}
            disabled={isDisabled}
            aria-label={label}
            data-testid="prompt-enhance-button"
            className={cn('h-10 w-10 flex-shrink-0 rounded-full', className)}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

PromptEnhanceButton.propTypes = {
  getValue: PropTypes.func.isRequired,
  onEnhanced: PropTypes.func.isRequired,
  getMetadata: PropTypes.func,
  disabled: PropTypes.bool,
  label: PropTypes.string,
  className: PropTypes.string,
};
