import { useEffect, useId, useRef, useState } from 'react';
import PropTypes from 'prop-types';

import { Loader2, Square } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { enhancePrompt } from '@/services/promptEnhancementService';

/**
 * Gradient sparkle icon (lucide "sparkles" geometry) — gives the button the
 * colorful "AI" look familiar from Gmail/Gemini and other enhancer buttons.
 */
function GradientSparkles({ className }) {
  const id = useId();
  const stroke = `url(#${id})`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6366F1" />
          <stop offset="0.5" stopColor="#A855F7" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <path
        d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"
        stroke={stroke}
      />
      <path d="M20 3v4" stroke={stroke} />
      <path d="M22 5h-4" stroke={stroke} />
      <path d="M4 17v2" stroke={stroke} />
      <path d="M5 18H3" stroke={stroke} />
    </svg>
  );
}

GradientSparkles.propTypes = { className: PropTypes.string };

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
  onLoadingChange,
  disabled = false,
  label = 'Enhance prompt',
  className,
}) {
  const [loading, setLoading] = useState(false);

  // Hosts pass a render-scoped `getValue` closure (e.g. `() => inputValue`), so
  // the value captured inside an async handler would be stale. Track the latest
  // closure in a ref — the host re-renders with a fresh closure whenever the
  // composer changes — so we can read the live draft after the request resolves.
  const getValueRef = useRef(getValue);
  useEffect(() => {
    getValueRef.current = getValue;
  });

  // Holds the AbortController for the in-flight request so a second click (or
  // unmount) can cancel it, mirroring the send/stop button behaviour.
  const abortRef = useRef(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const handleClick = async () => {
    // While a request is in flight, a click stops it instead of starting a new one.
    if (loading) {
      abortRef.current?.abort();
      return;
    }

    const draft = (getValueRef.current?.() || '').trim();
    if (!draft) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    onLoadingChange?.(true);
    try {
      const metadata = getMetadata ? getMetadata() : {};
      const enhanced = await enhancePrompt({ prompt: draft, metadata, signal: controller.signal });
      // The composer stays editable while the request is in flight. If the
      // draft changed in the meantime (user kept typing, or sent/cleared the
      // input), ignore this now-stale result rather than clobbering the
      // current composer with an enhancement of the old draft.
      if ((getValueRef.current?.() || '').trim() !== draft) {
        return;
      }
      if (enhanced && enhanced !== draft) {
        onEnhanced(enhanced);
      } else {
        toast.message(label, { description: 'No changes suggested.' });
      }
    } catch (error) {
      // A user-initiated cancel isn't a failure — surface nothing.
      if (controller.signal.aborted || error?.name === 'AbortError') {
        return;
      }
      toast.error(error?.message || 'Could not enhance the prompt. Please try again.');
    } finally {
      abortRef.current = null;
      setLoading(false);
      onLoadingChange?.(false);
    }
  };

  // While loading the button stays enabled so it can cancel; otherwise it
  // respects the host-provided disabled state.
  const isDisabled = loading ? false : disabled;
  const actionLabel = loading ? 'Stop enhancing' : label;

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
            aria-label={actionLabel}
            data-testid="prompt-enhance-button"
            data-loading={loading ? '' : undefined}
            className={cn(
              'group relative h-10 w-10 flex-shrink-0 overflow-hidden rounded-full',
              'border border-fuchsia-500/25 bg-gradient-to-br from-indigo-500/10 via-fuchsia-500/10 to-pink-500/10',
              'shadow-sm transition-all duration-200',
              'hover:scale-105 hover:border-fuchsia-500/45 hover:from-indigo-500/20 hover:via-fuchsia-500/20 hover:to-pink-500/20',
              'hover:bg-transparent hover:shadow-[0_3px_14px_-3px_rgba(217,70,239,0.55)]',
              'focus-visible:ring-2 focus-visible:ring-fuchsia-500/40 focus-visible:ring-offset-1',
              'disabled:opacity-60 disabled:hover:scale-100 disabled:hover:shadow-sm',
              className
            )}
          >
            {/* Soft sheen that sweeps across on hover */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/30 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-full dark:via-white/10"
            />
            {loading ? (
              <>
                {/* Spinner shows progress; on hover it swaps to a stop icon to
                    signal the request can be cancelled. */}
                <Loader2 className="h-4 w-4 animate-spin text-fuchsia-500 group-hover:hidden" />
                <Square
                  className="hidden h-3 w-3 text-fuchsia-500 group-hover:block"
                  fill="currentColor"
                />
              </>
            ) : (
              <GradientSparkles className="h-4 w-4 transition-transform duration-200 group-hover:rotate-6 group-hover:scale-110" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">
          {actionLabel}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

PromptEnhanceButton.propTypes = {
  getValue: PropTypes.func.isRequired,
  onEnhanced: PropTypes.func.isRequired,
  getMetadata: PropTypes.func,
  onLoadingChange: PropTypes.func,
  disabled: PropTypes.bool,
  label: PropTypes.string,
  className: PropTypes.string,
};
